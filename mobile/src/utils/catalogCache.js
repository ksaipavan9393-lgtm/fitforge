import { apiFetch } from '../config/api';
import offlineExercises from '../data/offlineExercises.json';
import { OFFLINE_INDIAN_FOODS } from './offlineFoods';
import {
  getCachedExercises,
  getCachedFoods,
  saveCachedExercises,
  saveCachedFoods,
} from './storage';

export const OFFLINE_EXERCISES = offlineExercises;

async function getFallbackExercises() {
  try {
    const cached = await getCachedExercises();
    if (cached.length > 0) return cached;
  } catch {
    // Fall back to bundled JSON on storage error.
  }
  return OFFLINE_EXERCISES;
}

async function getFallbackFoods() {
  try {
    const cached = await getCachedFoods();
    if (cached.length > 0) return cached;
  } catch {
    // Fall back to bundled JSON on storage error.
  }
  return OFFLINE_INDIAN_FOODS;
}

export async function fetchExercisesCatalog(queryClient) {
  try {
    const cached = await getCachedExercises();
    if (cached.length > 0 && queryClient) {
      queryClient.setQueryData(['exercises'], cached);
    }
  } catch {
    // Ignore storage read failure and proceed to network/bundled fallback.
  }

  try {
    const fresh = await apiFetch('/exercises', { timeoutMs: 6000 });
    if (Array.isArray(fresh) && fresh.length > 0) {
      saveCachedExercises(fresh).catch(() => {});
      return fresh;
    }
  } catch {
    // Offline / NoRouteToHostException falls back to cached or bundled JSON.
  }

  return getFallbackExercises();
}

export async function fetchFoodsCatalog(query = '', queryClient) {
  const trimmed = String(query || '').trim();

  if (!trimmed) {
    try {
      const cached = await getCachedFoods();
      if (cached.length > 0 && queryClient) {
        queryClient.setQueryData(['foods', ''], cached);
      }
    } catch {
      // Ignore storage read failure.
    }
  }

  try {
    const qParam = trimmed
      ? `?q=${encodeURIComponent(trimmed)}&limit=100`
      : '?limit=300';
    const fresh = await apiFetch(`/foods${qParam}`, { timeoutMs: 6000 });
    if (Array.isArray(fresh) && fresh.length > 0) {
      if (!trimmed) {
        saveCachedFoods(fresh).catch(() => {});
      }
      return fresh;
    }
  } catch {
    // Offline / NoRouteToHostException falls back to cached or bundled JSON.
  }

  return getFallbackFoods();
}
