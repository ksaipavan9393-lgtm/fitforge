import { Platform } from 'react-native';
import { requireOptionalNativeModule } from 'expo-modules-core';

const NativeHardwareStepCounter =
  Platform.OS === 'android'
    ? requireOptionalNativeModule('HardwareStepCounter')
    : null;

export async function isStepCounterAvailableAsync() {
  if (!NativeHardwareStepCounter?.isStepCounterAvailableAsync) {
    return false;
  }
  try {
    return Boolean(await NativeHardwareStepCounter.isStepCounterAvailableAsync());
  } catch {
    return false;
  }
}

export async function getBootStepCountAsync() {
  if (!NativeHardwareStepCounter?.getBootStepCountAsync) {
    throw new Error('Hardware step counter module is unavailable.');
  }
  return NativeHardwareStepCounter.getBootStepCountAsync();
}
