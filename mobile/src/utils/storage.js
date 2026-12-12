import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import { getLocalDateKey } from './dateUtils';

const ONBOARDING_KEY = 'fitforge_onboarding_profile';
const WATER_KEY_PREFIX = 'fitforge_daily_water_ml_';
const WATER_PENDING_KEY_PREFIX = 'fitforge_daily_water_pending_';
const STEPS_KEY_PREFIX = 'fitforge_daily_steps_';
const HW_STEP_BASELINE_PREFIX = 'fitforge_hw_step_baseline_';
const CACHED_EXERCISES_KEY = 'fitforge_cached_exercises';
const CACHED_FOODS_KEY = 'fitforge_cached_foods';
const OFFLINE_SET_QUEUE_KEY = 'fitforge_offline_set_queue';

const webMemoryTokens = new Map();

export async function setStoredToken(key, value) {
  if (value === undefined || value === null) {
    return;
  }
  const serialized = String(value);
  if (Platform.OS === 'web') {
    webMemoryTokens.set(key, serialized);
    await AsyncStorage.setItem(key, serialized);
    return;
  }
  await SecureStore.setItemAsync(key, serialized);
}

export async function getStoredToken(key) {
  if (Platform.OS === 'web') {
    if (webMemoryTokens.has(key)) {
      return webMemoryTokens.get(key);
    }
    const stored = await AsyncStorage.getItem(key);
    if (stored !== null) {
      webMemoryTokens.set(key, stored);
    }
    return stored;
  }
  return SecureStore.getItemAsync(key);
}

export async function removeStoredToken(key) {
  if (Platform.OS === 'web') {
    webMemoryTokens.delete(key);
    await AsyncStorage.removeItem(key);
    return;
  }
  await SecureStore.deleteItemAsync(key);
}

export async function saveOnboardingProfile(profile) {
  await AsyncStorage.setItem(ONBOARDING_KEY, JSON.stringify(profile));
}

export async function getOnboardingProfile() {
  const raw = await AsyncStorage.getItem(ONBOARDING_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export async function clearOnboardingProfile() {
  await AsyncStorage.removeItem(ONBOARDING_KEY);
}

export async function saveDailyWater(ml, dateKey = getLocalDateKey()) {
  await AsyncStorage.setItem(`${WATER_KEY_PREFIX}${dateKey}`, String(Math.max(0, Number(ml) || 0)));
}

export async function getDailyWater(dateKey = getLocalDateKey()) {
  const raw = await AsyncStorage.getItem(`${WATER_KEY_PREFIX}${dateKey}`);
  if (raw === null) return 0;
  const parsed = Number(raw);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
}

export async function saveDailyWaterPending(pending, dateKey = getLocalDateKey()) {
  const key = `${WATER_PENDING_KEY_PREFIX}${dateKey}`;
  if (!pending) {
    await AsyncStorage.removeItem(key);
    return;
  }
  await AsyncStorage.setItem(key, '1');
}

export async function getDailyWaterPending(dateKey = getLocalDateKey()) {
  const raw = await AsyncStorage.getItem(`${WATER_PENDING_KEY_PREFIX}${dateKey}`);
  return raw === '1';
}

export async function saveDailySteps(steps, dateKey = getLocalDateKey()) {
  await AsyncStorage.setItem(`${STEPS_KEY_PREFIX}${dateKey}`, String(Math.max(0, Math.round(Number(steps) || 0))));
}

export async function getDailySteps(dateKey = getLocalDateKey()) {
  const raw = await AsyncStorage.getItem(`${STEPS_KEY_PREFIX}${dateKey}`);
  if (raw === null) return 0;
  const parsed = Number(raw);
  return Number.isFinite(parsed) && parsed >= 0 ? Math.round(parsed) : 0;
}

export async function saveHardwareStepBaseline(dateKey = getLocalDateKey(), baseline) {
  if (!baseline || typeof baseline !== 'object') {
    await AsyncStorage.removeItem(`${HW_STEP_BASELINE_PREFIX}${dateKey}`);
    return;
  }
  const bootSteps = Math.max(0, Math.round(Number(baseline.bootSteps) || 0));
  const lastSyncedBootSteps = Math.max(0, Math.round(Number(baseline.lastSyncedBootSteps) || 0));
  const payload = {
    bootSteps,
    trackedDate: String(baseline.trackedDate || dateKey),
    lastSyncedBootSteps,
  };
  await AsyncStorage.setItem(`${HW_STEP_BASELINE_PREFIX}${dateKey}`, JSON.stringify(payload));
}

export async function getHardwareStepBaseline(dateKey = getLocalDateKey()) {
  const raw = await AsyncStorage.getItem(`${HW_STEP_BASELINE_PREFIX}${dateKey}`);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return null;
    const bootSteps = Number(parsed.bootSteps);
    const lastSyncedBootSteps = Number(parsed.lastSyncedBootSteps);
    if (!Number.isFinite(bootSteps) || !Number.isFinite(lastSyncedBootSteps)) {
      return null;
    }
    return {
      bootSteps: Math.max(0, Math.round(bootSteps)),
      trackedDate: String(parsed.trackedDate || dateKey),
      lastSyncedBootSteps: Math.max(0, Math.round(lastSyncedBootSteps)),
    };
  } catch {
    return null;
  }
}

export async function getCachedExercises() {
  const raw = await AsyncStorage.getItem(CACHED_EXERCISES_KEY);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export async function saveCachedExercises(exercises) {
  if (!Array.isArray(exercises) || exercises.length === 0) return;
  await AsyncStorage.setItem(CACHED_EXERCISES_KEY, JSON.stringify(exercises));
}

export async function getCachedFoods() {
  const raw = await AsyncStorage.getItem(CACHED_FOODS_KEY);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export async function saveCachedFoods(foods) {
  if (!Array.isArray(foods) || foods.length === 0) return;
  await AsyncStorage.setItem(CACHED_FOODS_KEY, JSON.stringify(foods));
}

export async function getQueuedWorkoutSets() {
  const raw = await AsyncStorage.getItem(OFFLINE_SET_QUEUE_KEY);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export async function setQueuedWorkoutSets(queue) {
  if (!Array.isArray(queue) || queue.length === 0) {
    await AsyncStorage.removeItem(OFFLINE_SET_QUEUE_KEY);
    return;
  }
  await AsyncStorage.setItem(OFFLINE_SET_QUEUE_KEY, JSON.stringify(queue));
}

export async function enqueueWorkoutSet(entry) {
  const current = await getQueuedWorkoutSets();
  const next = [...current, entry].slice(-50);
  await setQueuedWorkoutSets(next);
  return next;
}

export async function clearAllSessionStorage() {
  await Promise.all([
    removeStoredToken('accessToken'),
    removeStoredToken('refreshToken'),
    removeStoredToken('fitforge_guest_device_id'),
    removeStoredToken('fitforge_guest_creds'),
    AsyncStorage.removeItem('user'),
    AsyncStorage.removeItem(ONBOARDING_KEY),
    AsyncStorage.removeItem(OFFLINE_SET_QUEUE_KEY),
  ]);

  try {
    const allKeys = await AsyncStorage.getAllKeys();
    const scopedKeys = allKeys.filter(
      (k) =>
        k.startsWith(STEPS_KEY_PREFIX) ||
        k.startsWith(HW_STEP_BASELINE_PREFIX) ||
        k.startsWith(WATER_KEY_PREFIX) ||
        k.startsWith(WATER_PENDING_KEY_PREFIX)
    );
    if (scopedKeys.length > 0) {
      await AsyncStorage.multiRemove(scopedKeys);
    }
  } catch {
    // Ignore enumeration cleanup failure on partial storage adapters
  }
}
