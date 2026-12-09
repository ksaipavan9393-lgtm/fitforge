import { create } from 'zustand';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { calculateNutritionPlan } from '../utils/nutritionCalc';
import { getLocalDateKey } from '../utils/dateUtils';
import {
  getDailyWater,
  getOnboardingProfile,
  saveDailyWater,
  saveOnboardingProfile,
} from '../utils/storage';

const DEFAULT_DRAFT = {
  age: 26,
  gender: 'Male',
  heightCm: 174,
  weightKg: 74,
  targetWeightKg: 70,
  goal: 'recomp',
  activityLevel: 'moderate',
  preferences: ['High-Protein Indian'],
  notes: '',
};

export const useFitForgeStore = create((set, get) => ({
  draft: DEFAULT_DRAFT,
  profile: null,
  waterMl: 0,
  loggedFoods: [],
  hydrated: false,

  hydrate: async () => {
    try {
      const todayKey = getLocalDateKey();
      const [savedProfile, savedWater] = await Promise.all([
        getOnboardingProfile(),
        getDailyWater(todayKey),
      ]);
      if (savedProfile) {
        set({
          profile: savedProfile,
          draft: { ...DEFAULT_DRAFT, ...savedProfile },
          waterMl: savedWater,
          hydrated: true,
        });
      } else {
        set({ waterMl: savedWater, hydrated: true });
      }
    } catch {
      set({ hydrated: true });
    }
  },

  setProfileFromServer: async (remote) => {
    if (!remote) return;
    const base = calculateNutritionPlan({
      age: remote.age || DEFAULT_DRAFT.age,
      gender: remote.gender || DEFAULT_DRAFT.gender,
      heightCm: remote.heightCm || DEFAULT_DRAFT.heightCm,
      weightKg: remote.currentWeightKg || DEFAULT_DRAFT.weightKg,
      targetWeightKg: remote.targetWeightKg || remote.currentWeightKg || DEFAULT_DRAFT.targetWeightKg,
      goal: remote.fitnessGoal || DEFAULT_DRAFT.goal,
      activityLevel: remote.activityLevel || DEFAULT_DRAFT.activityLevel,
    });
    const merged = {
      ...DEFAULT_DRAFT,
      ...base,
      fullName: remote.fullName || 'FitForge Athlete',
      email: remote.email || '',
      bmi: remote.bmi ?? base.bmi,
      bmr: remote.bmr ?? base.bmr,
      tdee: remote.tdee ?? base.tdee,
      dailyCalories: remote.dailyCalories ?? base.dailyCalories,
      proteinGrams: remote.proteinTargetG ?? base.proteinGrams,
      carbsGrams: remote.carbsTargetG ?? base.carbsGrams,
      fatGrams: remote.fatTargetG ?? base.fatGrams,
      preferences: Array.isArray(remote.preferences) ? remote.preferences : DEFAULT_DRAFT.preferences,
      notes: remote.notes ?? '',
      completed: Boolean(remote.onboardingCompleted),
    };
    await saveOnboardingProfile(merged);
    set({ profile: merged, draft: merged });
  },

  setWaterMl: async (nextMl) => {
    const clamped = Math.max(0, Number(nextMl) || 0);
    set({ waterMl: clamped });
    await saveDailyWater(clamped, getLocalDateKey());
  },

  updateDraft: (patch) =>
    set((state) => ({
      draft: { ...state.draft, ...patch },
    })),

  togglePreference: (chip) =>
    set((state) => {
      const current = state.draft.preferences || [];
      const exists = current.includes(chip);
      return {
        draft: {
          ...state.draft,
          preferences: exists
            ? current.filter((item) => item !== chip)
            : [...current, chip],
        },
      };
    }),

  completeOnboarding: async () => {
    const current = get().draft;
    const plan = calculateNutritionPlan(current);
    let userMeta = {};
    try {
      const rawUser = await AsyncStorage.getItem('user');
      if (rawUser) userMeta = JSON.parse(rawUser);
    } catch {
      userMeta = {};
    }

    const completedProfile = {
      ...current,
      ...plan,
      fullName: current.fullName || userMeta.fullName || 'FitForge Athlete',
      email: current.email || userMeta.email || '',
      completed: true,
      updatedAt: new Date().toISOString(),
    };
    await saveOnboardingProfile(completedProfile);
    set({ profile: completedProfile, draft: completedProfile });
    return completedProfile;
  },

  addWater: async (deltaMl) => {
    const next = Math.max(0, get().waterMl + deltaMl);
    set({ waterMl: next });
    await saveDailyWater(next, getLocalDateKey());
  },

  logFoodItem: (food) =>
    set((state) => ({
      loggedFoods: [
        { ...food, loggedId: `${food.id}-${Date.now()}` },
        ...state.loggedFoods,
      ],
    })),

  resetSessionData: () =>
    set({
      profile: null,
      draft: DEFAULT_DRAFT,
      waterMl: 0,
      loggedFoods: [],
    }),
}));
