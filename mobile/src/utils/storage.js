import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import { getLocalDateKey } from './dateUtils';

const ONBOARDING_KEY = 'fitforge_onboarding_profile';
const AUTH_TOKEN_KEY = 'fitforge_auth_token';
const AUTH_USER_KEY = 'fitforge_auth_user';
const WATER_KEY_PREFIX = 'fitforge_daily_water_ml_';
const WATER_PENDING_KEY_PREFIX = 'fitforge_daily_water_pending_';
const STEPS_KEY_PREFIX = 'fitforge_daily_steps_';
const HW_STEP_BASELINE_PREFIX = 'fitforge_hw_step_baseline_';
const CACHED_KEY_PREFIX = 'fitforge_cached_';
const CACHED_EXERCISES_KEY = 'fitforge_cached_exercises';
const CACHED_FOODS_KEY = 'fitforge_cached_foods';
const CACHED_BARCODES_KEY = 'fitforge_cached_barcodes';
const CACHED_WORKOUT_SPLITS_KEY = 'fitforge_cached_workout_splits';
const CACHED_HOME_SNAPSHOT_KEY = 'fitforge_cached_home_snapshot';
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
    if (key === 'accessToken') {
      await AsyncStorage.setItem(AUTH_TOKEN_KEY, serialized);
    }
    return;
  }
  await SecureStore.setItemAsync(key, serialized);
  if (key === 'accessToken') {
    await AsyncStorage.removeItem(AUTH_TOKEN_KEY).catch(() => {});
  }
}

export async function getStoredToken(key) {
  if (Platform.OS === 'web') {
    if (webMemoryTokens.has(key)) {
      return webMemoryTokens.get(key);
    }
    let stored = await AsyncStorage.getItem(key);
    if (stored === null && key === 'accessToken') {
      stored = await AsyncStorage.getItem(AUTH_TOKEN_KEY);
    }
    if (stored !== null) {
      webMemoryTokens.set(key, stored);
    }
    return stored;
  }
  const secure = await SecureStore.getItemAsync(key);
  if (secure !== null) {
    return secure;
  }
  if (key === 'accessToken') {
    const legacy = await AsyncStorage.getItem(AUTH_TOKEN_KEY);
    if (legacy !== null) {
      await SecureStore.setItemAsync(key, legacy).catch(() => {});
      await AsyncStorage.removeItem(AUTH_TOKEN_KEY).catch(() => {});
      return legacy;
    }
  }
  return null;
}

export async function removeStoredToken(key) {
  if (key === 'accessToken') {
    await AsyncStorage.removeItem(AUTH_TOKEN_KEY);
  }
  if (Platform.OS === 'web') {
    webMemoryTokens.delete(key);
    await AsyncStorage.removeItem(key);
    return;
  }
  await SecureStore.deleteItemAsync(key);
}

export async function saveAuthSession(token, user, refreshToken = null) {
  if (token) {
    await setStoredToken('accessToken', token);
  }
  if (refreshToken) {
    await setStoredToken('refreshToken', refreshToken);
  }
  if (user && typeof user === 'object') {
    const serialized = JSON.stringify(user);
    await Promise.all([
      AsyncStorage.setItem(AUTH_USER_KEY, serialized),
      AsyncStorage.setItem('user', serialized),
    ]);
  }
}

export async function getAuthSession() {
  const [token, rawAuthUser, rawLegacyUser] = await Promise.all([
    getStoredToken('accessToken'),
    AsyncStorage.getItem(AUTH_USER_KEY),
    AsyncStorage.getItem('user'),
  ]);
  if (!token) return null;
  let user = null;
  const rawUser = rawAuthUser || rawLegacyUser;
  if (rawUser) {
    try {
      user = JSON.parse(rawUser);
    } catch {
      user = null;
    }
  }
  return { token, user };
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

export async function getCachedWorkoutSplits() {
  const raw = await AsyncStorage.getItem(CACHED_WORKOUT_SPLITS_KEY);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export async function saveCachedWorkoutSplits(splits) {
  if (!Array.isArray(splits) || splits.length === 0) return;
  await AsyncStorage.setItem(CACHED_WORKOUT_SPLITS_KEY, JSON.stringify(splits));
}

export async function getCachedHomeSnapshot() {
  const raw = await AsyncStorage.getItem(CACHED_HOME_SNAPSHOT_KEY);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
}

export async function saveCachedHomeSnapshot(snapshot) {
  if (!snapshot || typeof snapshot !== 'object') return;
  const existing = await getCachedHomeSnapshot();
  const merged = { ...(existing || {}), ...snapshot };
  await AsyncStorage.setItem(CACHED_HOME_SNAPSHOT_KEY, JSON.stringify(merged));
}

export async function getCachedBarcodes() {
  const raw = await AsyncStorage.getItem(CACHED_BARCODES_KEY);
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

export async function getCachedBarcode(barcode) {
  const code = String(barcode || '').trim();
  if (!code) return null;
  const map = await getCachedBarcodes();
  return map[code] || null;
}

export async function saveCachedBarcode(barcode, product) {
  const code = String(barcode || '').trim();
  if (!code || !product || typeof product !== 'object') return;
  const current = await getCachedBarcodes();
  const keys = Object.keys(current).filter((k) => k !== code);
  const trimmed = {};
  keys.slice(-99).forEach((k) => {
    trimmed[k] = current[k];
  });
  trimmed[code] = { ...product, barcode: code, cached: true };
  await AsyncStorage.setItem(CACHED_BARCODES_KEY, JSON.stringify(trimmed));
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
    AsyncStorage.removeItem(AUTH_TOKEN_KEY),
    AsyncStorage.removeItem(AUTH_USER_KEY),
    AsyncStorage.removeItem('user'),
    AsyncStorage.removeItem(ONBOARDING_KEY),
    AsyncStorage.removeItem(OFFLINE_SET_QUEUE_KEY),
    AsyncStorage.removeItem(CACHED_EXERCISES_KEY),
    AsyncStorage.removeItem(CACHED_FOODS_KEY),
    AsyncStorage.removeItem(CACHED_BARCODES_KEY),
    AsyncStorage.removeItem(CACHED_WORKOUT_SPLITS_KEY),
    AsyncStorage.removeItem(CACHED_HOME_SNAPSHOT_KEY),
  ]);

  try {
    const allKeys = await AsyncStorage.getAllKeys();
    const scopedKeys = allKeys.filter(
      (k) =>
        k.startsWith(STEPS_KEY_PREFIX) ||
        k.startsWith(HW_STEP_BASELINE_PREFIX) ||
        k.startsWith(WATER_KEY_PREFIX) ||
        k.startsWith(WATER_PENDING_KEY_PREFIX) ||
        k.startsWith(CACHED_KEY_PREFIX)
    );
    if (scopedKeys.length > 0) {
      await AsyncStorage.multiRemove(scopedKeys);
    }
  } catch {
    // Ignore enumeration cleanup failure on partial storage adapters
  }
}
