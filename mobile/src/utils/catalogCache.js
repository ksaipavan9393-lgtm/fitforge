import { apiFetch } from '../config/api';
import exercisesCatalog from '../data/exercisesCatalog.json';
import { OFFLINE_INDIAN_FOODS } from './offlineFoods';
import {
  getCachedExercises,
  getCachedFoods,
  saveCachedExercises,
  saveCachedFoods,
} from './storage';

export const OFFLINE_EXERCISES = exercisesCatalog;

const catalogByName = new Map(
  exercisesCatalog.map((item) => [String(item.name || '').trim().toLowerCase(), item])
);

export function enrichExercisesWithCatalog(list) {
  if (!Array.isArray(list) || list.length === 0) return OFFLINE_EXERCISES;
  const seen = new Set();
  const merged = list.map((ex) => {
    const key = String(ex.name || '').trim().toLowerCase();
    seen.add(key);
    const local = catalogByName.get(key);
    if (!local) return ex;
    return {
      ...local,
      ...ex,
      targetMuscles: ex.targetMuscles || local.targetMuscles,
      secondaryMuscles: ex.secondaryMuscles || local.secondaryMuscles,
      equipment: ex.equipment || local.equipment,
      difficulty: ex.difficulty || local.difficulty,
      formCues: Array.isArray(ex.formCues) && ex.formCues.length > 0 ? ex.formCues : local.formCues,
      mediaUrl: ex.mediaUrl || local.mediaUrl,
      frameUrls: Array.isArray(ex.frameUrls) && ex.frameUrls.length > 0 ? ex.frameUrls : local.frameUrls,
      demoType: ex.demoType || local.demoType,
    };
  });

  exercisesCatalog.forEach((local) => {
    const key = String(local.name || '').trim().toLowerCase();
    if (!seen.has(key)) {
      merged.push(local);
    }
  });

  return merged;
}

async function getFallbackExercises() {
  try {
    const cached = await getCachedExercises();
    if (cached.length > 0) return enrichExercisesWithCatalog(cached);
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
      queryClient.setQueryData(['exercises'], enrichExercisesWithCatalog(cached));
    }
  } catch {
    // Ignore storage read failure and proceed to network/bundled fallback.
  }

  try {
    const fresh = await apiFetch('/exercises', { timeoutMs: 6000 });
    if (Array.isArray(fresh) && fresh.length > 0) {
      const enriched = enrichExercisesWithCatalog(fresh);
      saveCachedExercises(enriched).catch(() => {});
      return enriched;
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
