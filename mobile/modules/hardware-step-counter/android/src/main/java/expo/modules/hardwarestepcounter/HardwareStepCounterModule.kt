package expo.modules.hardwarestepcounter

import android.Manifest
import android.content.Context
import android.content.pm.PackageManager
import android.hardware.Sensor
import android.hardware.SensorEvent
import android.hardware.SensorEventListener
import android.hardware.SensorManager
import android.os.Build
import android.os.Handler
import android.os.Looper
import androidx.core.content.ContextCompat
import expo.modules.kotlin.Promise
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.util.concurrent.atomic.AtomicBoolean

class HardwareStepCounterModule : Module() {
  private var activeSensorManager: SensorManager? = null
  private var activeListener: SensorEventListener? = null
  private var activeHandler: Handler? = null

  private fun unregisterActive() {
    activeHandler?.removeCallbacksAndMessages(null)
    activeHandler = null
    val listener = activeListener
    if (listener != null) {
      activeSensorManager?.unregisterListener(listener)
    }
    activeListener = null
    activeSensorManager = null
  }

  override fun definition() = ModuleDefinition {
    Name("HardwareStepCounter")

    OnDestroy {
      unregisterActive()
    }

    AsyncFunction("isStepCounterAvailableAsync") {
      val context = appContext.reactContext ?: return@AsyncFunction false
      val sensorManager = context.getSystemService(Context.SENSOR_SERVICE) as? SensorManager
        ?: return@AsyncFunction false
      sensorManager.getDefaultSensor(Sensor.TYPE_STEP_COUNTER) != null
    }

    AsyncFunction("getBootStepCountAsync") { promise: Promise ->
      val context = appContext.reactContext
      if (context == null) {
        promise.reject(CodedException("E_CONTEXT", "React context is unavailable.", null))
        return@AsyncFunction
      }

      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
        val granted = ContextCompat.checkSelfPermission(
          context,
          Manifest.permission.ACTIVITY_RECOGNITION
        ) == PackageManager.PERMISSION_GRANTED
        if (!granted) {
          promise.reject(CodedException("E_PERMISSION", "ACTIVITY_RECOGNITION permission is required.", null))
          return@AsyncFunction
        }
      }

      val sensorManager = context.getSystemService(Context.SENSOR_SERVICE) as? SensorManager
      val stepSensor = sensorManager?.getDefaultSensor(Sensor.TYPE_STEP_COUNTER)
      if (sensorManager == null || stepSensor == null) {
        promise.reject(CodedException("E_UNAVAILABLE", "Hardware step counter sensor is not available.", null))
        return@AsyncFunction
      }

      unregisterActive()

      val settled = AtomicBoolean(false)
      val mainHandler = Handler(Looper.getMainLooper())
      val listener = object : SensorEventListener {
        override fun onSensorChanged(event: SensorEvent?) {
          val rawSteps = event?.values?.firstOrNull()?.toDouble() ?: return
          if (settled.compareAndSet(false, true)) {
            mainHandler.removeCallbacksAndMessages(null)
            sensorManager.unregisterListener(this)
            if (activeListener === this) {
              activeListener = null
              activeSensorManager = null
              activeHandler = null
            }
            promise.resolve(rawSteps)
          }
        }

        override fun onAccuracyChanged(sensor: Sensor?, accuracy: Int) {
          // No action needed for single-shot boot step counter read.
        }
      }

      activeSensorManager = sensorManager
      activeListener = listener
      activeHandler = mainHandler

      val registered = sensorManager.registerListener(
        listener,
        stepSensor,
        SensorManager.SENSOR_DELAY_NORMAL,
        mainHandler
      )
      if (!registered) {
        unregisterActive()
        if (settled.compareAndSet(false, true)) {
          promise.reject(CodedException("E_SENSOR_REGISTER", "Failed to register TYPE_STEP_COUNTER listener.", null))
        }
        return@AsyncFunction
      }

      sensorManager.flush(listener)

      mainHandler.postDelayed({
        if (settled.compareAndSet(false, true)) {
          sensorManager.unregisterListener(listener)
          if (activeListener === listener) {
            activeListener = null
            activeSensorManager = null
            activeHandler = null
          }
          promise.reject(CodedException("E_TIMEOUT", "Timed out waiting for hardware step counter event.", null))
        }
      }, 2500L)
    }
  }
}
