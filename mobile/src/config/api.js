import { Platform } from 'react-native';
import Constants from 'expo-constants';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  clearAllSessionStorage,
  getQueuedWorkoutSets,
  getStoredToken,
  removeStoredToken,
  setQueuedWorkoutSets,
  setStoredToken,
} from '../utils/storage';

export function resolveBaseApiUrl() {
  const envUrl = process.env.EXPO_PUBLIC_API_URL;
  if (envUrl && envUrl.trim()) {
    const normalized = envUrl.trim().replace(/\/+$/, '');
    return normalized.endsWith('/api') ? normalized : `${normalized}/api`;
  }
  if (Platform.OS !== 'web') {
    const hostUri =
      Constants.expoConfig?.hostUri ||
      Constants.expoGoConfig?.debuggerHost ||
      Constants.manifest2?.extra?.expoGo?.debuggerHost ||
      Constants.manifest?.debuggerHost ||
      '';
    const host = hostUri.split(':')[0];
    if (host && host !== 'localhost' && host !== '127.0.0.1') {
      return `http://${host}:5145/api`;
    }
    return 'http://127.0.0.1:5145/api';
  }
  return 'http://localhost:5145/api';
}

export const API_BASE_URL = resolveBaseApiUrl();

let refreshPromise = null;
let guestPromise = null;
let flushPromise = null;
let unauthorizedHandler = null;
let handlingUnauthorized = false;

export function setUnauthorizedHandler(handler) {
  unauthorizedHandler = typeof handler === 'function' ? handler : null;
}

async function triggerUnauthorizedRecovery() {
  if (handlingUnauthorized) return;
  handlingUnauthorized = true;
  try {
    if (unauthorizedHandler) {
      await Promise.resolve(unauthorizedHandler()).catch(() => {});
    }
    await clearAllSessionStorage().catch(() => {});
  } finally {
    setTimeout(() => {
      handlingUnauthorized = false;
    }, 500);
  }
}

let networkState = { isOffline: false, queuedCount: 0 };
const networkListeners = new Set();

function notifyNetworkListeners() {
  const snapshot = { ...networkState };
  networkListeners.forEach((fn) => {
    try {
      fn(snapshot);
    } catch {
      // Ignore listener error
    }
  });
}

function updateNetworkState(patch) {
  const prevOffline = networkState.isOffline;
  networkState = { ...networkState, ...patch };
  notifyNetworkListeners();
  if (prevOffline && patch.isOffline === false) {
    flushOfflineWorkoutQueue().catch(() => {});
  }
}

export function getNetworkStatus() {
  return { ...networkState };
}

export function subscribeNetworkStatus(listener) {
  networkListeners.add(listener);
  listener({ ...networkState });
  return () => {
    networkListeners.delete(listener);
  };
}

function generateRandomDeviceId() {
  const partA = Date.now().toString(16);
  const partB = Math.random().toString(36).slice(2, 12);
  const partC = Math.random().toString(36).slice(2, 12);
  return `ff_${partA}_${partB}_${partC}`;
}

export async function ensureGuestSession() {
  const existing = await getStoredToken('accessToken');
  if (existing) return true;

  if (guestPromise) return guestPromise;

  guestPromise = (async () => {
    try {
      let deviceId = await getStoredToken('fitforge_guest_device_id');
      if (!deviceId || deviceId.length < 16) {
        deviceId = generateRandomDeviceId();
        await setStoredToken('fitforge_guest_device_id', deviceId);
      }

      const baseUrl = resolveBaseApiUrl();
      const guestResp = await fetch(`${baseUrl}/auth/guest`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ deviceId }),
      });

      if (!guestResp.ok) return false;
      updateNetworkState({ isOffline: false });

      const data = await guestResp.json();
      if (!data?.accessToken) return false;

      await setStoredToken('accessToken', data.accessToken);
      await setStoredToken('refreshToken', data.refreshToken);
      await AsyncStorage.setItem(
        'user',
        JSON.stringify(
          data.user || {
            id: data.id,
            email: data.email,
            fullName: data.fullName,
            isGuest: true,
          }
        )
      );
      return true;
    } catch {
      updateNetworkState({ isOffline: true });
      return false;
    } finally {
      guestPromise = null;
    }
  })();

  return guestPromise;
}

async function attemptSilentRefresh() {
  if (refreshPromise) return refreshPromise;

  refreshPromise = (async () => {
    try {
      const [accessToken, refreshToken] = await Promise.all([
        getStoredToken('accessToken'),
        getStoredToken('refreshToken'),
      ]);
      if (!accessToken || !refreshToken) return false;

      const baseUrl = resolveBaseApiUrl();
      const resp = await fetch(`${baseUrl}/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ accessToken, refreshToken }),
      });

      if (!resp.ok) {
        await removeStoredToken('accessToken');
        await removeStoredToken('refreshToken');
        return false;
      }

      const data = await resp.json();
      if (data?.accessToken && data?.refreshToken) {
        await setStoredToken('accessToken', data.accessToken);
        await setStoredToken('refreshToken', data.refreshToken);
        updateNetworkState({ isOffline: false });
        return true;
      }
      return false;
    } catch {
      updateNetworkState({ isOffline: true });
      return false;
    } finally {
      refreshPromise = null;
    }
  })();

  return refreshPromise;
}

function normalizeNetworkError(err, baseUrl) {
  const msg = String(err?.message || err || '');
  const isAbortOrNetwork =
    err?.name === 'AbortError' ||
    /abort|cancel|network request failed|failed to fetch|timeout|timed out|could not connect/i.test(msg);
  if (!isAbortOrNetwork) {
    return err instanceof Error ? err : new Error(msg || 'Network error');
  }
  const host =
    String(baseUrl || '')
      .replace(/^https?:\/\//i, '')
      .replace(/\/api\/?$/i, '')
      .trim() || '192.168.1.3:5145';
  const friendly = new Error(`Server unreachable — check Wi-Fi connection to ${host}`);
  friendly.isNetworkError = true;
  friendly.cause = err;
  return friendly;
}

async function performFetch(normalizedPath, options, tokenOverride) {
  const token = tokenOverride !== undefined ? tokenOverride : await getStoredToken('accessToken');
  const baseUrl = resolveBaseApiUrl();
  const defaultTimeout = normalizedPath.startsWith('/auth/') ? 15000 : 12000;
  const {
    timeoutMs = defaultTimeout,
    _retried,
    ...fetchOptions
  } = options || {};

  const headers = {
    'Content-Type': 'application/json',
    ...(fetchOptions.headers || {}),
  };

  if (token && !headers.Authorization) {
    headers.Authorization = `Bearer ${token}`;
  }

  let controller = null;
  let timer = null;
  if (!fetchOptions.signal && typeof AbortController !== 'undefined' && timeoutMs > 0) {
    controller = new AbortController();
    timer = setTimeout(() => controller.abort(), timeoutMs);
  }

  try {
    return await fetch(`${baseUrl}${normalizedPath}`, {
      ...fetchOptions,
      headers,
      signal: fetchOptions.signal || (controller ? controller.signal : undefined),
    });
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export async function apiFetch(path, options = {}) {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  let response;
  try {
    response = await performFetch(normalizedPath, options);
    updateNetworkState({ isOffline: false });
  } catch (networkErr) {
    updateNetworkState({ isOffline: true });
    throw normalizeNetworkError(networkErr, resolveBaseApiUrl());
  }

  const isAuthEndpoint = normalizedPath.startsWith('/auth/');
  if (response.status === 401 && !isAuthEndpoint) {
    if (!options._retried) {
      const refreshed = await attemptSilentRefresh();
      if (refreshed) {
        const freshToken = await getStoredToken('accessToken');
        response = await performFetch(
          normalizedPath,
          { ...options, _retried: true },
          freshToken
        );
      }
    }
    if (response.status === 401 && !options.skipAuthRedirect) {
      await triggerUnauthorizedRecovery();
    }
  }

  const text = await response.text();
  let data = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = text;
    }
  }

  if (!response.ok) {
    const message =
      (data && (data.error || data.message || data.title || data.detail)) ||
      `Request failed (${response.status})`;
    const error = new Error(message);
    error.status = response.status;
    error.data = data;
    throw error;
  }

  return data;
}

export async function checkBackendHealth() {
  const baseUrl = resolveBaseApiUrl().replace(/\/api$/, '');
  try {
    const resp = await fetch(`${baseUrl}/health`, { method: 'GET' });
    const online = resp.ok;
    updateNetworkState({ isOffline: !online });
    return online;
  } catch {
    updateNetworkState({ isOffline: true });
    return false;
  }
}

export async function deleteAccount() {
  return apiFetch('/auth/account', { method: 'DELETE' });
}

export async function flushOfflineWorkoutQueue() {
  if (flushPromise) return flushPromise;

  flushPromise = (async () => {
    const queued = await getQueuedWorkoutSets();
    updateNetworkState({ queuedCount: queued.length });
    if (queued.length === 0) return { synced: 0, remaining: 0 };

    const remaining = [];
    let synced = 0;
    const createdSessionMap = new Map();

    for (const item of queued) {
      try {
        let sid = item.sessionId || createdSessionMap.get(item.sessionName) || null;
        if (!sid) {
          const session = await apiFetch('/workouts/sessions', {
            method: 'POST',
            body: JSON.stringify({
              name: item.sessionName || item.exerciseName || 'Workout Session',
              planId: 0,
            }),
          });
          sid = session?.id || null;
          if (sid && item.sessionName) {
            createdSessionMap.set(item.sessionName, sid);
          }
        }

        if (!sid) {
          remaining.push(item);
          continue;
        }

        await apiFetch(`/workouts/sessions/${sid}/sets`, {
          method: 'POST',
          body: JSON.stringify({
            exerciseId: item.exerciseId,
            reps: item.reps,
            weight: item.weightKg,
          }),
        });
        synced++;
      } catch {
        remaining.push(item);
      }
    }

    await setQueuedWorkoutSets(remaining);
    updateNetworkState({ queuedCount: remaining.length });
    return { synced, remaining: remaining.length };
  })().finally(() => {
    flushPromise = null;
  });

  return flushPromise;
}
