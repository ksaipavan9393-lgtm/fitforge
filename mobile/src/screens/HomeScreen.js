import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AppState,
  KeyboardAvoidingView,
  Linking,
  Modal,
  PermissionsAndroid,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Ionicons } from '@expo/vector-icons';
import { Pedometer } from 'expo-sensors';
import {
  getBootStepCountAsync,
  isStepCounterAvailableAsync,
} from '../../modules/hardware-step-counter';
import {
  apiFetch,
  ensureGuestSession,
  getNetworkStatus,
  subscribeNetworkStatus,
} from '../config/api';
import { useNetworkBannerOffset } from '../components/NetworkBanner';
import {
  FadeSlideSection,
  FloatingCard,
  GradientPillButton,
  GradientRing,
  HeroFloatingCard,
  NeuCircleButton,
  NeuInput,
} from '../components/TactileUI';
import FitForgeLogo from '../components/FitForgeLogo';
import { HomeSkeleton } from '../components/SkeletonLoader';
import { useFitForgeStore } from '../store/onboardingStore';
import { calculateNutritionPlan } from '../utils/nutritionCalc';
import { getLocalDateKey, getLocalDayShortName } from '../utils/dateUtils';
import {
  getCachedHomeSnapshot,
  getCachedWorkoutSplits,
  getDailySteps,
  getDailyWater,
  getDailyWaterPending,
  getHardwareStepBaseline,
  saveCachedHomeSnapshot,
  saveCachedWorkoutSplits,
  saveDailySteps,
  saveDailyWater,
  saveDailyWaterPending,
  saveHardwareStepBaseline,
} from '../utils/storage';
import {
  COLORS,
  FLOATING_BORDER,
  GRID_GAP,
  RADII,
  SCREEN_PAD,
  SECTION_GAP,
  TABULAR_NUMS,
} from '../theme/tokens';

const STEP_GOAL = 10000;

function getGreetingPrefix() {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good Morning';
  if (hour < 17) return 'Good Afternoon';
  return 'Good Evening';
}

export default function HomeScreen({ navigation }) {
  const insets = useSafeAreaInsets();
  const queryClient = useQueryClient();
  const [today, setToday] = useState(() => getLocalDateKey());
  const todayShort = getLocalDayShortName();

  const [localSteps, setLocalSteps] = useState(0);
  const [pedometerStatus, setPedometerStatus] = useState('auto');
  const [stepModalOpen, setStepModalOpen] = useState(false);
  const [manualStepInput, setManualStepInput] = useState('');
  const [savingSteps, setSavingSteps] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [waterMutating, setWaterMutating] = useState(false);
  const [loading, setLoading] = useState(true);
  const [cachedSnapshot, setCachedSnapshot] = useState(null);
  const bannerOffset = useNetworkBannerOffset();
  const syncTimerRef = useRef(null);
  const subscriptionRef = useRef(null);
  const sessionBaseRef = useRef(0);
  const localStepsRef = useRef(0);
  const todayRef = useRef(today);
  const hwSyncInFlightRef = useRef(false);

  useEffect(() => {
    localStepsRef.current = localSteps;
  }, [localSteps]);

  useEffect(() => {
    todayRef.current = today;
  }, [today]);

  useEffect(() => {
    return subscribeNetworkStatus((st) => {
      if (st?.isOffline) {
        setLoading(false);
      }
    });
  }, []);

  const scheduleStepSync = useCallback((nextCount, syncDate = today) => {
    if (syncTimerRef.current) clearTimeout(syncTimerRef.current);
    syncTimerRef.current = setTimeout(async () => {
      try {
        const updated = await apiFetch('/activity/steps', {
          method: 'POST',
          body: JSON.stringify({ steps: nextCount, date: syncDate }),
        });
        if (updated) {
          queryClient.setQueryData(['dailySteps', syncDate], updated);
        }
      } catch {
        // Offline/guest keeps persisted local steps cleanly.
      }
    }, 1200);
  }, [queryClient, today]);

  const ensureAndroidStepPermission = useCallback(async (promptUser) => {
    if (Platform.OS !== 'android' || Platform.Version < 29) {
      return { granted: true, canAskAgain: true };
    }
    try {
      const alreadyGranted = await PermissionsAndroid.check(
        PermissionsAndroid.PERMISSIONS.ACTIVITY_RECOGNITION
      );
      if (alreadyGranted) {
        return { granted: true, canAskAgain: true };
      }
      if (!promptUser) {
        return { granted: false, canAskAgain: true };
      }
      const res = await PermissionsAndroid.request(
        PermissionsAndroid.PERMISSIONS.ACTIVITY_RECOGNITION,
        {
          title: 'Physical Activity Permission',
          message:
            'FitForge reads Android’s hardware step counter when you open or refresh Today without draining background battery.',
          buttonPositive: 'Allow',
          buttonNegative: 'Not now',
        }
      );
      if (res === PermissionsAndroid.RESULTS.GRANTED) {
        return { granted: true, canAskAgain: true };
      }
      return {
        granted: false,
        canAskAgain: res !== PermissionsAndroid.RESULTS.NEVER_ASK_AGAIN,
      };
    } catch {
      return { granted: false, canAskAgain: true };
    }
  }, []);

  const reconcileHardwareSteps = useCallback(async (
    targetDate = today,
    { promptPermission = true } = {}
  ) => {
    if (Platform.OS !== 'android' || hwSyncInFlightRef.current) {
      return { handled: false };
    }
    hwSyncInFlightRef.current = true;
    try {
      const available = await isStepCounterAvailableAsync();
      if (!available) {
        return { handled: false };
      }

      const perm = await ensureAndroidStepPermission(promptPermission);
      if (!perm.granted) {
        setPedometerStatus('denied');
        return { handled: true, granted: false, canAskAgain: perm.canAskAgain };
      }

      const rawBoot = await getBootStepCountAsync();
      const currentBootSteps = Math.max(0, Math.round(Number(rawBoot) || 0));
      const [savedSteps, existingBaseline] = await Promise.all([
        getDailySteps(targetDate),
        getHardwareStepBaseline(targetDate),
      ]);

      let nextDaily = targetDate === todayRef.current
        ? Math.max(savedSteps, localStepsRef.current)
        : savedSteps;

      if (!existingBaseline || existingBaseline.trackedDate !== targetDate) {
        await saveHardwareStepBaseline(targetDate, {
          bootSteps: currentBootSteps,
          trackedDate: targetDate,
          lastSyncedBootSteps: currentBootSteps,
        });
      } else if (currentBootSteps < existingBaseline.lastSyncedBootSteps) {
        // Device rebooted: reset hardware counter baseline cleanly while preserving today's logged steps.
        await saveHardwareStepBaseline(targetDate, {
          bootSteps: currentBootSteps,
          trackedDate: targetDate,
          lastSyncedBootSteps: currentBootSteps,
        });
      } else {
        const delta = currentBootSteps - existingBaseline.lastSyncedBootSteps;
        if (delta > 0) {
          nextDaily = savedSteps + delta;
          await saveDailySteps(nextDaily, targetDate);
          await saveHardwareStepBaseline(targetDate, {
            bootSteps: existingBaseline.bootSteps,
            trackedDate: targetDate,
            lastSyncedBootSteps: currentBootSteps,
          });
        }
      }

      sessionBaseRef.current = nextDaily;
      localStepsRef.current = nextDaily;
      setLocalSteps(nextDaily);
      setPedometerStatus('hardware-active');
      if (nextDaily > 0) {
        scheduleStepSync(nextDaily, targetDate);
      }
      return { handled: true, granted: true, steps: nextDaily };
    } catch {
      return { handled: false };
    } finally {
      hwSyncInFlightRef.current = false;
    }
  }, [ensureAndroidStepPermission, scheduleStepSync, today]);

  const reconcileIosSteps = useCallback(async (
    targetDate = today,
    { promptPermission = false } = {}
  ) => {
    if (Platform.OS !== 'ios') {
      return { handled: false };
    }
    try {
      const available = await Pedometer.isAvailableAsync();
      if (!available) {
        return { handled: false };
      }

      let perm = null;
      if (typeof Pedometer.getPermissionsAsync === 'function') {
        perm = await Pedometer.getPermissionsAsync();
      }
      if ((!perm || perm.status !== 'granted') && promptPermission && typeof Pedometer.requestPermissionsAsync === 'function') {
        perm = await Pedometer.requestPermissionsAsync();
      }
      if (perm && perm.status && perm.status !== 'granted') {
        setPedometerStatus('denied');
        return { handled: true, granted: false, canAskAgain: perm.canAskAgain !== false };
      }

      const [year, month, day] = String(targetDate).split('-').map(Number);
      const start = new Date(year, (month || 1) - 1, day || 1, 0, 0, 0, 0);
      const end = new Date();
      const [savedSteps, past] = await Promise.all([
        getDailySteps(targetDate),
        Pedometer.getStepCountAsync(start, end).catch(() => null),
      ]);

      const pastSteps = typeof past?.steps === 'number' ? Math.max(0, Math.round(past.steps)) : 0;
      const base = targetDate === todayRef.current
        ? Math.max(savedSteps, localStepsRef.current)
        : savedSteps;
      const nextDaily = Math.max(base, pastSteps);

      if (nextDaily > savedSteps) {
        await saveDailySteps(nextDaily, targetDate);
      }
      sessionBaseRef.current = nextDaily;
      localStepsRef.current = nextDaily;
      setLocalSteps(nextDaily);
      setPedometerStatus('active');
      if (nextDaily > 0) {
        scheduleStepSync(nextDaily, targetDate);
      }
      return { handled: true, granted: true, steps: nextDaily };
    } catch {
      return { handled: false };
    }
  }, [scheduleStepSync, today]);

  const reconcileBackgroundSteps = useCallback(async (
    targetDate = today,
    options = { promptPermission: false }
  ) => {
    if (Platform.OS === 'android') {
      return reconcileHardwareSteps(targetDate, options);
    }
    if (Platform.OS === 'ios') {
      return reconcileIosSteps(targetDate, options);
    }
    return { handled: false };
  }, [reconcileHardwareSteps, reconcileIosSteps, today]);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        const nextToday = getLocalDateKey();
        if (nextToday !== todayRef.current) {
          todayRef.current = nextToday;
          sessionBaseRef.current = 0;
          localStepsRef.current = 0;
          setLocalSteps(0);
          setToday(nextToday);
        }
        reconcileBackgroundSteps(nextToday, { promptPermission: false }).catch(() => {});
        queryClient.invalidateQueries({ queryKey: ['dailySteps', nextToday] });
      }
    });
    return () => {
      if (sub && typeof sub.remove === 'function') sub.remove();
    };
  }, [queryClient, reconcileBackgroundSteps]);

  const profile = useFitForgeStore((s) => s.profile);
  const draft = useFitForgeStore((s) => s.draft);
  const waterMl = useFitForgeStore((s) => s.waterMl);
  const addWater = useFitForgeStore((s) => s.addWater);
  const setWaterMl = useFitForgeStore((s) => s.setWaterMl);
  const loggedFoods = useFitForgeStore((s) => s.loggedFoods);

  const plan = useMemo(
    () => profile || calculateNutritionPlan(draft),
    [profile, draft]
  );

  const firstName = useMemo(() => {
    const raw = (plan?.fullName || '').trim();
    if (!raw || raw === 'FitForge Athlete') return 'Athlete';
    return raw.split(' ')[0];
  }, [plan?.fullName]);

  const { data: splits = [], isLoading: loadingSplits } = useQuery({
    queryKey: ['workoutSplits'],
    retry: false,
    queryFn: async () => {
      try {
        const res = await apiFetch('/workouts/splits', { timeoutMs: 5000 });
        if (Array.isArray(res) && res.length > 0) {
          saveCachedWorkoutSplits(res).catch(() => {});
        }
        return Array.isArray(res) ? res : [];
      } catch {
        const cached = await getCachedWorkoutSplits().catch(() => []);
        return cached;
      } finally {
        setLoading(false);
      }
    },
  });

  const { data: serverFoodLogs } = useQuery({
    queryKey: ['nutritionLogs', today],
    retry: false,
    queryFn: async () => {
      try {
        const res = await apiFetch(`/nutrition/logs?date=${today}`, { timeoutMs: 5000 });
        if (res && typeof res.totalCalories === 'number') {
          const snap = {
            date: today,
            calories: res.totalCalories || 0,
            protein: res.totalProtein || 0,
            carbs: res.totalCarbs || 0,
            fat: res.totalFat || 0,
          };
          setCachedSnapshot((prev) => ({ ...(prev || {}), ...snap }));
          saveCachedHomeSnapshot(snap).catch(() => {});
        }
        return res;
      } catch {
        return null;
      }
    },
  });

  const { data: serverWater } = useQuery({
    queryKey: ['waterLogs', today],
    retry: false,
    queryFn: async () => {
      try {
        const res = await apiFetch(`/nutrition/water?date=${today}`, { timeoutMs: 5000 });
        if (typeof res?.totalMl === 'number') {
          const [cachedWater, pendingSync] = await Promise.all([
            getDailyWater(today),
            getDailyWaterPending(today),
          ]);
          if (pendingSync && cachedWater !== res.totalMl) {
            const delta = cachedWater - res.totalMl;
            try {
              const reconciled = await apiFetch('/nutrition/water', {
                method: 'POST',
                timeoutMs: 5000,
                body: JSON.stringify({ amountMl: delta, date: today }),
              });
              const finalMl = typeof reconciled?.totalMl === 'number' ? reconciled.totalMl : cachedWater;
              await saveDailyWaterPending(false, today);
              await setWaterMl(finalMl);
              return { totalMl: finalMl };
            } catch {
              await setWaterMl(cachedWater);
              return { totalMl: cachedWater };
            }
          }
          if (!pendingSync && res.totalMl === 0 && cachedWater > 0) {
            await setWaterMl(cachedWater);
            return { totalMl: cachedWater };
          }
          await saveDailyWaterPending(false, today);
          await setWaterMl(res.totalMl);
        }
        return res;
      } catch {
        return null;
      }
    },
  });

  const { data: serverSteps } = useQuery({
    queryKey: ['dailySteps', today],
    retry: false,
    queryFn: async () => {
      try {
        const res = await apiFetch(`/activity/steps?date=${today}`, { timeoutMs: 5000 });
        if (typeof res?.steps === 'number') {
          const cached = await getDailySteps(today);
          const best = Math.max(cached, res.steps);
          setLocalSteps(best);
          await saveDailySteps(best, today);
          if (cached > res.steps) {
            try {
              const synced = await apiFetch('/activity/steps', {
                method: 'POST',
                timeoutMs: 5000,
                body: JSON.stringify({ steps: cached, date: today }),
              });
              if (synced) return synced;
            } catch {
              // Offline fallback keeps cached value.
            }
          }
        }
        return res;
      } catch {
        return null;
      }
    },
  });

  const { data: weightSummary } = useQuery({
    queryKey: ['measurements', 'weight'],
    retry: false,
    queryFn: async () => {
      try {
        const res = await apiFetch('/measurements?type=weight&limit=14', { timeoutMs: 5000 });
        if (res && (res.latestWeightKg !== undefined || res.targetWeightKg !== undefined)) {
          const snap = {
            latestWeightKg: res.latestWeightKg ?? null,
            targetWeightKg: res.targetWeightKg ?? null,
          };
          setCachedSnapshot((prev) => ({ ...(prev || {}), ...snap }));
          saveCachedHomeSnapshot(snap).catch(() => {});
        }
        return res;
      } catch {
        return null;
      }
    },
  });

  const startLivePedometer = async (mountedFlag, persistedBase) => {
    try {
      if (Platform.OS === 'android') {
        const hwResult = await reconcileHardwareSteps(today, { promptPermission: true });
        if (hwResult.handled) {
          return hwResult;
        }
      }

      const available = await Pedometer.isAvailableAsync();
      if (!available || !mountedFlag()) {
        if (mountedFlag()) setPedometerStatus('unavailable');
        return false;
      }

      if (typeof Pedometer.requestPermissionsAsync === 'function') {
        const perm = await Pedometer.requestPermissionsAsync();
        if (perm && perm.status && perm.status !== 'granted') {
          if (mountedFlag()) setPedometerStatus('denied');
          return perm;
        }
      }

      if (mountedFlag()) setPedometerStatus('active');

      const start = new Date();
      start.setHours(0, 0, 0, 0);
      let baseForWatch = Math.max(persistedBase, localStepsRef.current);
      try {
        const past = await Pedometer.getStepCountAsync(start, new Date());
        if (mountedFlag() && typeof past?.steps === 'number' && past.steps > 0) {
          const merged = Math.max(baseForWatch, past.steps);
          baseForWatch = merged;
          localStepsRef.current = merged;
          setLocalSteps(merged);
          await saveDailySteps(merged, today);
          scheduleStepSync(merged);
        }
      } catch {
        // Android Expo Go sometimes omits historical getStepCountAsync; watchStepCount handles live steps.
      }

      sessionBaseRef.current = baseForWatch;

      if (subscriptionRef.current && typeof subscriptionRef.current.remove === 'function') {
        subscriptionRef.current.remove();
      }
      subscriptionRef.current = Pedometer.watchStepCount((result) => {
        if (!mountedFlag() || typeof result?.steps !== 'number' || result.steps <= 0) return;
        const nextVal = sessionBaseRef.current + result.steps;
        localStepsRef.current = nextVal;
        setLocalSteps(nextVal);
        saveDailySteps(nextVal, today);
        scheduleStepSync(nextVal);
      });
      return { granted: true };
    } catch {
      if (mountedFlag()) setPedometerStatus('unavailable');
      return false;
    }
  };

  useEffect(() => {
    let mounted = true;
    const offlineGuard = setTimeout(() => {
      if (mounted) setLoading(false);
    }, 2500);

    (async () => {
      try {
        const [cachedSplits, snap, persisted, cachedWater] = await Promise.all([
          getCachedWorkoutSplits().catch(() => []),
          getCachedHomeSnapshot().catch(() => null),
          getDailySteps(today).catch(() => 0),
          getDailyWater(today).catch(() => 0),
        ]);
        if (mounted) {
          if (Array.isArray(cachedSplits) && cachedSplits.length > 0) {
            const existing = queryClient.getQueryData(['workoutSplits']);
            if (!Array.isArray(existing) || existing.length === 0) {
              queryClient.setQueryData(['workoutSplits'], cachedSplits);
            }
          }
          if (snap) {
            setCachedSnapshot(snap);
          }
          if (persisted > 0) {
            setLocalSteps((prev) => Math.max(prev, persisted));
          }
          if (cachedWater > 0) {
            setWaterMl(cachedWater);
          }
          if (getNetworkStatus().isOffline || snap || cachedSplits.length > 0) {
            setLoading(false);
          }
        }
      } finally {
        if (mounted) {
          setLoading(false);
        }
      }

      const hadProvisioned = await ensureGuestSession();
      if (hadProvisioned && mounted) {
        queryClient.invalidateQueries({ queryKey: ['workoutSplits'] });
        queryClient.invalidateQueries({ queryKey: ['dailySteps', today] });
        queryClient.invalidateQueries({ queryKey: ['measurements', 'weight'] });
      }

      if (Platform.OS === 'web') {
        if (mounted) setPedometerStatus('sensor-web');
        return;
      }

      const latestPersisted = await getDailySteps(today).catch(() => 0);
      await startLivePedometer(() => mounted, latestPersisted);
    })();

    return () => {
      mounted = false;
      clearTimeout(offlineGuard);
      if (syncTimerRef.current) clearTimeout(syncTimerRef.current);
      if (subscriptionRef.current && typeof subscriptionRef.current.remove === 'function') {
        subscriptionRef.current.remove();
      }
    };
  }, [today]);

  const handleRequestStepPermission = async () => {
    if (Platform.OS === 'web') {
      setManualStepInput(String(displaySteps));
      setStepModalOpen(true);
      return;
    }
    const persisted = await getDailySteps(today);
    const result = await startLivePedometer(() => true, Math.max(persisted, localSteps));
    if (
      result &&
      ((result.status && result.status !== 'granted') || result.granted === false) &&
      result.canAskAgain === false
    ) {
      Linking.openSettings().catch(() => {});
    } else if (pedometerStatus === 'unavailable') {
      Linking.openSettings().catch(() => {});
    }
  };

  const handleRefresh = useCallback(async () => {
    if (refreshing) return;
    setRefreshing(true);
    try {
      const activeDate = getLocalDateKey();
      if (activeDate !== todayRef.current) {
        todayRef.current = activeDate;
        sessionBaseRef.current = 0;
        localStepsRef.current = 0;
        setLocalSteps(0);
        setToday(activeDate);
      }
      await reconcileBackgroundSteps(activeDate, { promptPermission: true });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['workoutSplits'] }),
        queryClient.invalidateQueries({ queryKey: ['nutritionLogs', activeDate] }),
        queryClient.invalidateQueries({ queryKey: ['waterLogs', activeDate] }),
        queryClient.invalidateQueries({ queryKey: ['dailySteps', activeDate] }),
        queryClient.invalidateQueries({ queryKey: ['measurements', 'weight'] }),
      ]);
    } finally {
      setRefreshing(false);
    }
  }, [queryClient, reconcileBackgroundSteps, refreshing]);

  const activeSplit = splits[0] || null;
  const todaySplitDay = useMemo(() => {
    const days = activeSplit?.days || [];
    return (
      days.find((d) => (d.dayName || '').toLowerCase() === todayShort.toLowerCase()) ||
      days[0] || {
        dayName: todayShort,
        focus: 'Pull',
        isRestDay: false,
        exercises: [],
      }
    );
  }, [activeSplit, todayShort]);

  const localTotals = useMemo(() => {
    return loggedFoods.reduce(
      (acc, item) => {
        const factor = (item.portionSize || item.servingSizeDefault || 100) / 100;
        return {
          calories: acc.calories + Math.round((item.caloriesPer100g || 0) * factor),
          protein: acc.protein + Math.round((item.proteinPer100g || 0) * factor),
          carbs: acc.carbs + Math.round((item.carbsPer100g || 0) * factor),
          fat: acc.fat + Math.round((item.fatPer100g || 0) * factor),
        };
      },
      { calories: 0, protein: 0, carbs: 0, fat: 0 }
    );
  }, [loggedFoods]);

  const snapToday = cachedSnapshot?.date === today ? cachedSnapshot : null;
  const totalCalories = serverFoodLogs
    ? serverFoodLogs.totalCalories || 0
    : (snapToday?.calories || 0) + localTotals.calories;
  const totalProtein = serverFoodLogs
    ? serverFoodLogs.totalProtein || 0
    : (snapToday?.protein || 0) + localTotals.protein;
  const totalCarbs = serverFoodLogs
    ? serverFoodLogs.totalCarbs || 0
    : (snapToday?.carbs || 0) + localTotals.carbs;
  const totalFat = serverFoodLogs
    ? serverFoodLogs.totalFat || 0
    : (snapToday?.fat || 0) + localTotals.fat;
  const displayWaterMl = waterMl > 0
    ? waterMl
    : typeof serverWater?.totalMl === 'number'
      ? serverWater.totalMl
      : 0;
  const displaySteps = typeof serverSteps?.steps === 'number'
    ? Math.max(serverSteps.steps, localSteps)
    : localSteps;

  const currentWeightKg = weightSummary?.latestWeightKg ?? cachedSnapshot?.latestWeightKg ?? plan.weightKg ?? 0;
  const targetWeightKg = weightSummary?.targetWeightKg ?? cachedSnapshot?.targetWeightKg ?? plan.targetWeightKg ?? 0;

  const calorieProgress = Math.min(1, totalCalories / Math.max(1, plan.dailyCalories));
  const stepProgress = Math.min(1, displaySteps / STEP_GOAL);

  const handleWaterDelta = async (deltaMl) => {
    if (waterMutating) return;
    setWaterMutating(true);
    try {
      const nextLocal = Math.max(0, displayWaterMl + deltaMl);
      await saveDailyWater(nextLocal, today);
      await saveDailyWaterPending(true, today);
      await setWaterMl(nextLocal);
      queryClient.setQueryData(['waterLogs', today], { totalMl: nextLocal });
      try {
        const updated = await apiFetch('/nutrition/water', {
          method: 'POST',
          body: JSON.stringify({ amountMl: deltaMl, date: today }),
        });
        if (typeof updated?.totalMl === 'number') {
          await saveDailyWaterPending(false, today);
          await setWaterMl(updated.totalMl);
          queryClient.setQueryData(['waterLogs', today], updated);
        }
      } catch {
        // Guest/offline keeps AsyncStorage water total and pending flag until synced.
      }
    } finally {
      setWaterMutating(false);
    }
  };

  const handleSaveManualSteps = async () => {
    if (savingSteps) return;
    setSavingSteps(true);
    try {
      const parsed = Math.max(0, Math.round(Number(manualStepInput) || 0));
      sessionBaseRef.current = parsed;
      localStepsRef.current = parsed;
      setLocalSteps(parsed);
      await saveDailySteps(parsed, today);
      if (Platform.OS === 'android') {
        try {
          if (await isStepCounterAvailableAsync()) {
            const rawBoot = await getBootStepCountAsync();
            const bootNow = Math.max(0, Math.round(Number(rawBoot) || 0));
            const existing = await getHardwareStepBaseline(today);
            await saveHardwareStepBaseline(today, {
              bootSteps: existing?.trackedDate === today ? existing.bootSteps : bootNow,
              trackedDate: today,
              lastSyncedBootSteps: bootNow,
            });
          }
        } catch {
          // Ignore if sensor unavailable/ungranted during manual edit.
        }
      }
      setStepModalOpen(false);
      try {
        const updated = await apiFetch('/activity/steps', {
          method: 'POST',
          body: JSON.stringify({ steps: parsed, date: today }),
        });
        if (updated) {
          queryClient.setQueryData(['dailySteps', today], updated);
        }
      } catch {
        // Guest/offline keeps persisted step count.
      }
    } finally {
      setSavingSteps(false);
    }
  };

  const handleStartTodayWorkout = () => {
    const dayExercises = (todaySplitDay?.exercises || []).map((ex) => ({
      id: ex.exerciseId,
      name: ex.exerciseName,
      category: ex.category,
      targetSets: String(ex.targetSets || 3),
      targetReps: String(ex.targetReps || 10),
      lastWeightKg: ex.lastWeightKg,
      lastReps: ex.lastReps,
      nextTarget: ex.nextTarget,
    }));

    navigation.navigate('Train', {
      subTab: 'log',
      dayQueue: dayExercises,
      dayTitle: `${todaySplitDay?.dayName || todayShort} · ${todaySplitDay?.focus || 'Training'}`,
    });
  };

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <View style={{ flex: 1, paddingTop: bannerOffset }}>
        <ScrollView
          contentContainerStyle={[
            styles.scrollContent,
            {
              paddingTop: SCREEN_PAD,
              paddingBottom: Math.max(insets.bottom + 156, 168),
            },
          ]}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={handleRefresh}
              colors={[COLORS.coral]}
              tintColor={COLORS.coral}
            />
          }
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.topBar}>
            <FitForgeLogo variant="icon" size={42} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={styles.greeting} numberOfLines={2}>
                {getGreetingPrefix()}, {firstName}
              </Text>
              <Text style={styles.dateSubtitle}>{new Date().toDateString()}</Text>
            </View>
            <NeuCircleButton
              size={48}
              onPress={() => navigation.getParent()?.navigate('Profile') || navigation.navigate('Profile')}
              accessibilityLabel="Open profile and settings"
              icon={<Ionicons name="settings-outline" size={20} color={COLORS.textPrimary} />}
            />
          </View>

          {loading && loadingSplits && splits.length === 0 && !bannerOffset ? (
            <HomeSkeleton />
          ) : (
            <>
              <FadeSlideSection delay={0}>
                <HeroFloatingCard animated style={styles.heroCard}>
                  <View style={styles.heroTopRow}>
                    <View style={styles.heroBadge}>
                      <Ionicons name="barbell-outline" size={14} color={COLORS.amber} />
                      <Text style={styles.heroBadgeText} maxFontSizeMultiplier={1.45}>
                        {activeSplit?.name || '5-Day Hybrid Split'}
                      </Text>
                    </View>
                    <Text style={styles.heroGoalTag} maxFontSizeMultiplier={1.45}>
                      {plan.goalLabel}
                    </Text>
                  </View>

                  <Text style={styles.heroDayTitle} numberOfLines={2}>
                    {todaySplitDay?.dayName || todayShort} ·{' '}
                    {todaySplitDay?.isRestDay
                      ? 'Active Recovery'
                      : todaySplitDay?.focus || 'Training'}
                  </Text>

                  <Text style={styles.heroPreview} numberOfLines={3}>
                    {todaySplitDay?.isRestDay
                      ? `Target ${STEP_GOAL.toLocaleString()} recovery steps & hit ${plan.proteinGrams}g protein today.`
                      : (todaySplitDay?.exercises || []).length > 0
                        ? `${todaySplitDay.exercises.length} exercises: ${todaySplitDay.exercises
                            .slice(0, 3)
                            .map((e) => e.exerciseName)
                            .join(', ')}`
                        : cachedSnapshot?.recentWorkoutSummary || 'Tap below to load your exercises and track live sets.'}
                  </Text>

                <GradientPillButton
                  title={todaySplitDay?.isRestDay ? 'Open Train Hub' : 'Start Workout'}
                  onPress={handleStartTodayWorkout}
                />
              </HeroFloatingCard>
            </FadeSlideSection>

            <FadeSlideSection delay={40}>
              <View style={styles.twoColRow}>
                <FloatingCard
                  style={styles.colCard}
                  onPress={() => navigation.navigate('Eat')}
                  accessibilityLabel="Open daily nutrition diary"
                >
                  <Text
                    style={styles.cardLabel}
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    minimumFontScale={0.72}
                    maxFontSizeMultiplier={1.45}
                  >
                    Calories
                  </Text>
                  <GradientRing
                    progress={calorieProgress || 0.06}
                    size={106}
                    strokeWidth={10}
                    valueText={`${Math.max(0, plan.dailyCalories - totalCalories)}`}
                    label="kcal left"
                  />
                  <Text
                    style={styles.metricLine}
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    minimumFontScale={0.75}
                    maxFontSizeMultiplier={1.4}
                  >
                    {totalCalories} / {plan.dailyCalories} kcal
                  </Text>
                  <Text
                    style={styles.subMetric}
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    minimumFontScale={0.75}
                    maxFontSizeMultiplier={1.4}
                  >
                    P {totalProtein}g · C {totalCarbs}g · F {totalFat}g
                  </Text>
                </FloatingCard>

                <FloatingCard style={styles.colCard}>
                  <View style={styles.stepCardTop}>
                    <Text
                      style={styles.cardLabel}
                      numberOfLines={1}
                      adjustsFontSizeToFit
                      minimumFontScale={0.72}
                      maxFontSizeMultiplier={1.45}
                    >
                      Steps
                    </Text>
                    <Pressable
                      onPress={() => {
                        setManualStepInput(String(displaySteps));
                        setStepModalOpen(true);
                      }}
                      hitSlop={8}
                      accessibilityRole="button"
                      accessibilityLabel="Edit step count"
                      style={styles.pencilBtn}
                    >
                      <Ionicons name="create-outline" size={16} color={COLORS.textMuted} />
                    </Pressable>
                  </View>

                  <Pressable
                    onPress={handleRequestStepPermission}
                    accessibilityRole="button"
                    accessibilityLabel="Enable or sync pedometer steps"
                    style={styles.stepsTapArea}
                  >
                    <GradientRing
                      progress={stepProgress || 0.05}
                      size={106}
                      strokeWidth={10}
                      valueText={`${displaySteps.toLocaleString()}`}
                      label={`of ${STEP_GOAL.toLocaleString()}`}
                    />

                    <Text
                      style={styles.metricLine}
                      numberOfLines={1}
                      adjustsFontSizeToFit
                      minimumFontScale={0.75}
                      maxFontSizeMultiplier={1.4}
                    >
                      {Math.round(stepProgress * 100)}% of daily goal
                    </Text>
                    <Text
                      style={[
                        styles.subMetric,
                        { textAlign: 'center' },
                        pedometerStatus === 'denied' && { color: COLORS.coral },
                      ]}
                      numberOfLines={2}
                      maxFontSizeMultiplier={1.4}
                    >
                      {pedometerStatus === 'hardware-active'
                        ? 'Hardware counter active'
                        : pedometerStatus === 'active'
                          ? 'Auto pedometer live'
                          : pedometerStatus === 'denied'
                            ? 'Sensor off · Tap to enable'
                            : 'Auto sync ready'}
                    </Text>
                  </Pressable>
                </FloatingCard>
              </View>
            </FadeSlideSection>

            <FadeSlideSection delay={80}>
              <View style={styles.twoColRow}>
                <FloatingCard style={styles.colCard}>
                  <View style={styles.iconTitleRow}>
                    <Ionicons name="water" size={16} color={COLORS.hydrationBlue} />
                    <Text
                      style={styles.cardLabel}
                      numberOfLines={1}
                      adjustsFontSizeToFit
                      minimumFontScale={0.72}
                      maxFontSizeMultiplier={1.45}
                    >
                      Hydration
                    </Text>
                  </View>
                  <Text
                    style={styles.bigNumber}
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    minimumFontScale={0.75}
                    maxFontSizeMultiplier={1.45}
                  >
                    {displayWaterMl} ml
                  </Text>
                  <Text
                    style={styles.subMetric}
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    minimumFontScale={0.75}
                    maxFontSizeMultiplier={1.4}
                  >
                    Goal: 3,000 ml
                  </Text>
                  <View style={styles.waterBtnRow}>
                    <Pressable
                      onPress={() => handleWaterDelta(-250)}
                      disabled={waterMutating}
                      accessibilityRole="button"
                      accessibilityLabel="Subtract 250 ml"
                      style={[styles.waterSmallBtn, FLOATING_BORDER, waterMutating && { opacity: 0.55 }]}
                    >
                      <Text style={styles.waterSmallText} numberOfLines={1} maxFontSizeMultiplier={1.35}>
                        -250
                      </Text>
                    </Pressable>
                    <Pressable
                      onPress={() => handleWaterDelta(250)}
                      disabled={waterMutating}
                      accessibilityRole="button"
                      accessibilityLabel="Add 250 ml"
                      style={[styles.waterAddBtn, waterMutating && { opacity: 0.6 }]}
                    >
                      <Text style={styles.waterAddText} numberOfLines={1} maxFontSizeMultiplier={1.35}>
                        +250 ml
                      </Text>
                    </Pressable>
                  </View>
                </FloatingCard>

                <FloatingCard
                  style={styles.colCard}
                  onPress={() => navigation.navigate('Train', { subTab: 'progress' })}
                  accessibilityLabel="Track and weigh-in body weight"
                >
                  <View style={styles.iconTitleRow}>
                    <Ionicons name="scale-outline" size={16} color={COLORS.coral} />
                    <Text
                      style={styles.cardLabel}
                      numberOfLines={1}
                      adjustsFontSizeToFit
                      minimumFontScale={0.72}
                      maxFontSizeMultiplier={1.45}
                    >
                      Body Weight
                    </Text>
                  </View>
                  <Text
                    style={styles.bigNumber}
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    minimumFontScale={0.75}
                    maxFontSizeMultiplier={1.45}
                  >
                    {Number(currentWeightKg).toFixed(1)} kg
                  </Text>
                  <Text
                    style={styles.subMetric}
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    minimumFontScale={0.75}
                    maxFontSizeMultiplier={1.4}
                  >
                    Target: {Number(targetWeightKg).toFixed(1)} kg
                  </Text>
                  <View style={styles.weightActionPill}>
                    <Text style={styles.weightActionText} numberOfLines={2} maxFontSizeMultiplier={1.4}>
                      Track &amp; Weigh-In →
                    </Text>
                  </View>
                </FloatingCard>
              </View>
            </FadeSlideSection>
          </>
        )}
      </ScrollView>
      </View>

      <Modal
        visible={stepModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setStepModalOpen(false)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={styles.modalBackdrop}
        >
          <Pressable
            style={styles.modalBackdropInner}
            onPress={() => setStepModalOpen(false)}
          >
            <Pressable onPress={() => {}} style={styles.modalSheetWrap}>
              <FloatingCard style={styles.modalCard}>
                <Text style={styles.modalTitle}>Update Steps Manually</Text>
                <Text style={styles.modalCopy}>
                  Sync steps from your smartwatch or treadmill for {today}.
                </Text>
                <NeuInput
                  value={manualStepInput}
                  onChangeText={setManualStepInput}
                  keyboardType="numeric"
                  placeholder="e.g. 9000"
                />
                <View style={styles.modalActions}>
                  <Pressable
                    onPress={() => setStepModalOpen(false)}
                    accessibilityRole="button"
                    accessibilityLabel="Cancel manual step update"
                    style={styles.cancelBtn}
                  >
                    <Text style={styles.cancelText}>Cancel</Text>
                  </Pressable>
                  <GradientPillButton
                    title="Save Steps"
                    onPress={handleSaveManualSteps}
                    loading={savingSteps}
                    style={{ flex: 1 }}
                  />
                </View>
              </FloatingCard>
            </Pressable>
          </Pressable>
        </KeyboardAvoidingView>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.canvas,
  },
  scrollContent: {
    padding: SCREEN_PAD,
    paddingBottom: 168,
    gap: SECTION_GAP,
    width: '100%',
    maxWidth: 1440,
    alignSelf: 'center',
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: GRID_GAP,
  },
  greeting: {
    fontSize: 24,
    fontWeight: '800',
    color: COLORS.textPrimary,
  },
  dateSubtitle: {
    fontSize: 13,
    color: COLORS.textMuted,
    marginTop: 2,
  },
  heroCard: {
    gap: 10,
  },
  heroTopRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 6,
  },
  heroBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexShrink: 1,
    backgroundColor: 'rgba(255,255,255,0.08)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: RADII.pill,
  },
  heroBadgeText: {
    color: COLORS.amber,
    fontSize: 11,
    fontWeight: '700',
    flexShrink: 1,
  },
  heroGoalTag: {
    color: COLORS.textMutedOnNavy,
    fontSize: 11,
    fontWeight: '600',
    flexShrink: 1,
  },
  heroDayTitle: {
    color: COLORS.textOnNavy,
    fontSize: 22,
    fontWeight: '800',
  },
  heroPreview: {
    color: COLORS.textMutedOnNavy,
    fontSize: 13,
    lineHeight: 18,
    marginBottom: 4,
  },
  twoColRow: {
    flexDirection: 'row',
    gap: GRID_GAP,
    alignItems: 'stretch',
  },
  colCard: {
    flex: 1,
    minWidth: 0,
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    padding: 14,
  },
  stepCardTop: {
    width: '100%',
    minHeight: 32,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  stepsTapArea: {
    width: '100%',
    alignItems: 'center',
    gap: 8,
  },
  pencilBtn: {
    position: 'absolute',
    right: -10,
    top: -10,
    minWidth: 48,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  metricLine: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.textPrimary,
    ...TABULAR_NUMS,
  },
  subMetric: {
    fontSize: 11,
    fontWeight: '600',
    color: COLORS.textMuted,
    ...TABULAR_NUMS,
  },
  iconTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    maxWidth: '100%',
  },
  bigNumber: {
    fontSize: 22,
    fontWeight: '800',
    color: COLORS.textPrimary,
    ...TABULAR_NUMS,
  },
  waterBtnRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    width: '100%',
    gap: 8,
    marginTop: 4,
  },
  waterSmallBtn: {
    backgroundColor: COLORS.inset,
    borderRadius: RADII.pill,
    minWidth: 48,
    minHeight: 48,
    paddingVertical: 8,
    paddingHorizontal: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  waterSmallText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.textMuted,
    ...TABULAR_NUMS,
  },
  waterAddBtn: {
    flex: 1,
    minWidth: 72,
    minHeight: 48,
    backgroundColor: COLORS.navy,
    borderRadius: RADII.pill,
    paddingVertical: 8,
    paddingHorizontal: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  waterAddText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.textOnNavy,
    textAlign: 'center',
    ...TABULAR_NUMS,
  },
  weightActionPill: {
    width: '100%',
    minHeight: 48,
    justifyContent: 'center',
    backgroundColor: COLORS.inset,
    borderRadius: RADII.pill,
    paddingVertical: 8,
    paddingHorizontal: 10,
    alignItems: 'center',
    marginTop: 4,
  },
  weightActionText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.coral,
    textAlign: 'center',
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
    justifyContent: 'center',
  },
  modalBackdropInner: {
    flex: 1,
    justifyContent: 'center',
    padding: SCREEN_PAD,
  },
  modalSheetWrap: {
    width: '100%',
    maxWidth: 520,
    alignSelf: 'center',
  },
  modalCard: {
    gap: 12,
    padding: 20,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: COLORS.textPrimary,
  },
  modalCopy: {
    fontSize: 13,
    color: COLORS.textMuted,
  },
  modalActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 4,
  },
  cancelBtn: {
    minWidth: 48,
    minHeight: 48,
    justifyContent: 'center',
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  cancelText: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.textMuted,
  },
});
