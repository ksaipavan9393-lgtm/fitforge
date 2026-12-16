import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AppState,
  FlatList,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import * as Haptics from 'expo-haptics';
import {
  apiFetch,
  ensureGuestSession,
  flushOfflineWorkoutQueue,
  getNetworkStatus,
  subscribeNetworkStatus,
} from '../config/api';
import { fetchExercisesCatalog, OFFLINE_EXERCISES } from '../utils/catalogCache';
import { enqueueWorkoutSet, getQueuedWorkoutSets, saveCachedHomeSnapshot } from '../utils/storage';
import ExerciseFormModal from '../components/ExerciseFormModal';
import {
  FadeSlideSection,
  FloatingCard,
  GradientPillButton,
  GradientRing,
  HeroFloatingCard,
  InsetRow,
  NeuCircleButton,
  NeuInput,
} from '../components/TactileUI';
import { WorkoutListSkeleton } from '../components/SkeletonLoader';
import {
  COLORS,
  FLOATING_BORDER,
  GRID_GAP,
  RADII,
  SCREEN_PAD,
  SECTION_GAP,
  TABULAR_NUMS,
} from '../theme/tokens';

const BADGE_LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';

const MUSCLE_FILTERS = [
  { key: 'all', label: 'All' },
  { key: 'chest', label: 'Chest' },
  { key: 'back', label: 'Back' },
  { key: 'shoulders', label: 'Shoulders' },
  { key: 'biceps', label: 'Biceps' },
  { key: 'triceps', label: 'Triceps' },
  { key: 'legs', label: 'Legs' },
  { key: 'glutes', label: 'Glutes' },
  { key: 'abs', label: 'Abs' },
  { key: 'cardio', label: 'Cardio' },
];

async function triggerImpact(style = Haptics.ImpactFeedbackStyle.Light) {
  if (Platform.OS === 'web') return;
  try {
    await Haptics.impactAsync(style);
  } catch {
    // Ignore haptic unavailability on unsupported simulators
  }
}

async function triggerSuccess() {
  if (Platform.OS === 'web') return;
  try {
    await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
  } catch {
    // Ignore haptic unavailability
  }
}

function formatNextTarget(nextTarget) {
  if (!nextTarget) return '';
  if (typeof nextTarget === 'string') return nextTarget;
  if (typeof nextTarget === 'object') {
    if (nextTarget.weightKg !== undefined && nextTarget.reps !== undefined) {
      return `${nextTarget.weightKg} kg × ${nextTarget.reps}`;
    }
    return nextTarget.recommendation || '';
  }
  return '';
}

export default function WorkoutsScreen({
  navigation,
  route,
  embedded = false,
  onSwitchTrainTab,
}) {
  const insets = useSafeAreaInsets();
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [muscleFilter, setMuscleFilter] = useState('all');
  const [dayQueue, setDayQueue] = useState([]);
  const [dayTitle, setDayTitle] = useState('');
  const [showAllLibrary, setShowAllLibrary] = useState(false);
  const [activeExercise, setActiveExercise] = useState(null);
  const [activeSessionId, setActiveSessionId] = useState(null);
  const [startingSession, setStartingSession] = useState(false);
  const [isLoggingSet, setIsLoggingSet] = useState(false);
  const [completingSession, setCompletingSession] = useState(false);
  const [completionSummary, setCompletionSummary] = useState(null);
  const [syncNote, setSyncNote] = useState('');
  const [sets, setSets] = useState([]);
  const [weightKg, setWeightKg] = useState(40);
  const [reps, setReps] = useState(10);
  const [restSeconds, setRestSeconds] = useState(60);
  const [timerRunning, setTimerRunning] = useState(false);
  const [queuedCount, setQueuedCount] = useState(0);
  const [demoExercise, setDemoExercise] = useState(null);
  const [isOffline, setIsOffline] = useState(() => getNetworkStatus().isOffline);
  const restEndTimeRef = useRef(0);
  const logInFlightRef = useRef(false);
  const sessionInitPromiseRef = useRef(null);

  const syncOfflineQueue = async () => {
    try {
      const result = await flushOfflineWorkoutQueue();
      setQueuedCount(result?.remaining || 0);
      if (result?.synced > 0) {
        queryClient.invalidateQueries({ queryKey: ['workoutProgress'] });
        queryClient.invalidateQueries({ queryKey: ['workoutSplits'] });
        queryClient.invalidateQueries({ queryKey: ['workoutSessions'] });
      }
    } catch {
      const q = await getQueuedWorkoutSets();
      setQueuedCount(q.length);
    }
  };

  useEffect(() => {
    const unsub = subscribeNetworkStatus((st) => setIsOffline(Boolean(st?.isOffline)));
    return unsub;
  }, []);

  useEffect(() => {
    syncOfflineQueue();
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        syncOfflineQueue();
        if (timerRunning && restEndTimeRef.current > 0) {
          const left = Math.max(0, Math.ceil((restEndTimeRef.current - Date.now()) / 1000));
          setRestSeconds(left);
          if (left === 0) {
            setTimerRunning(false);
            triggerSuccess();
          }
        }
      }
    });
    return () => {
      if (sub && typeof sub.remove === 'function') sub.remove();
    };
  }, [timerRunning]);

  const { data: exercises = [], isLoading, isError, error, refetch } = useQuery({
    queryKey: ['exercises'],
    queryFn: () => fetchExercisesCatalog(queryClient),
    initialData: OFFLINE_EXERCISES,
    initialDataUpdatedAt: 0,
  });

  const { data: progress } = useQuery({
    queryKey: ['workoutProgress'],
    queryFn: () => apiFetch('/workouts/progress?weeks=6'),
    retry: false,
  });

  const { data: recentSessions = [] } = useQuery({
    queryKey: ['workoutSessions'],
    queryFn: async () => {
      try {
        return await apiFetch('/workouts/sessions?limit=5');
      } catch {
        return [];
      }
    },
  });

  useEffect(() => {
    const incomingQueue = route?.params?.dayQueue;
    const incomingTitle = route?.params?.dayTitle;
    if (Array.isArray(incomingQueue) && incomingQueue.length > 0) {
      setDayQueue(incomingQueue);
      setDayTitle(incomingTitle || 'Planned Split Day');
      setShowAllLibrary(false);
      setSearch('');
      setMuscleFilter('all');
      setActiveExercise(null);
    }
  }, [route?.params?.dayQueue, route?.params?.dayTitle, route?.params?.stamp]);

  const progressMap = useMemo(() => {
    const map = {};
    (progress?.exerciseProgress || []).forEach((item) => {
      if (item.exerciseId) {
        map[item.exerciseId] = item;
      }
    });
    return map;
  }, [progress]);

  const getOverloadHint = (exerciseId, fallbackItem = null) => {
    const prog = progressMap[exerciseId];
    if (prog && prog.weeklyPoints && prog.weeklyPoints.length > 0) {
      const latest = prog.weeklyPoints[prog.weeklyPoints.length - 1];
      const nextWeight = prog.nextSessionTarget?.weightKg ?? latest.topWeightKg + 2.5;
      const nextReps = prog.nextSessionTarget?.reps ?? latest.repsAtTopWeight;
      return {
        label: `Last: ${latest.topWeightKg} kg × ${latest.repsAtTopWeight} → Target: ${nextWeight} kg × ${nextReps}`,
        suggestedWeight: nextWeight,
        suggestedReps: nextReps,
      };
    }
    if (fallbackItem?.lastWeightKg > 0) {
      const targetObj = typeof fallbackItem.nextTarget === 'object' ? fallbackItem.nextTarget : null;
      const targetStr = formatNextTarget(fallbackItem.nextTarget);
      return {
        label: `Last: ${fallbackItem.lastWeightKg} kg × ${fallbackItem.lastReps || 8} → ${targetStr || 'Add +2.5 kg'}`,
        suggestedWeight: targetObj?.weightKg ?? fallbackItem.lastWeightKg + 2.5,
        suggestedReps: targetObj?.reps ?? fallbackItem.lastReps ?? 8,
      };
    }
    if (fallbackItem?.nextTarget) {
      const targetObj = typeof fallbackItem.nextTarget === 'object' ? fallbackItem.nextTarget : null;
      const targetStr = formatNextTarget(fallbackItem.nextTarget);
      return {
        label: targetStr ? `Target: ${targetStr}` : 'Tap to log set',
        suggestedWeight: targetObj?.weightKg ?? null,
        suggestedReps: targetObj?.reps ?? null,
      };
    }
    return null;
  };

  const filteredExercises = useMemo(() => {
    const q = search.trim().toLowerCase();
    return exercises.filter((item) => {
      const cat = (item.category || '').toLowerCase();
      const muscleMatch = muscleFilter === 'all' || cat === muscleFilter;
      const textMatch =
        !q ||
        (item.name || '').toLowerCase().includes(q) ||
        cat.includes(q);
      return muscleMatch && textMatch;
    });
  }, [exercises, search, muscleFilter]);

  const isSplitViewActive =
    !showAllLibrary &&
    dayQueue.length > 0 &&
    muscleFilter === 'all' &&
    !search.trim();

  const displayedExercises = useMemo(() => {
    if (!isSplitViewActive) return filteredExercises;
    const catalogById = new Map(exercises.map((e) => [e.id, e]));
    return dayQueue.map((qItem) => {
      const full = catalogById.get(qItem.id);
      return {
        ...(full || {}),
        ...qItem,
        category: qItem.category || full?.category || 'strength',
        difficulty: qItem.difficulty || full?.difficulty || 'intermediate',
        equipment: qItem.equipment || full?.equipment || 'barbell',
        _queueItem: qItem,
      };
    });
  }, [isSplitViewActive, filteredExercises, exercises, dayQueue]);

  const startRestCountdown = (seconds) => {
    const safeSec = Math.max(0, Math.min(180, Math.round(seconds)));
    restEndTimeRef.current = Date.now() + safeSec * 1000;
    setRestSeconds(safeSec);
    setTimerRunning(safeSec > 0);
  };

  useEffect(() => {
    if (!timerRunning) {
      return undefined;
    }
    if (restEndTimeRef.current <= 0) {
      restEndTimeRef.current = Date.now() + restSeconds * 1000;
    }
    const timer = setInterval(() => {
      const remaining = Math.max(0, Math.ceil((restEndTimeRef.current - Date.now()) / 1000));
      setRestSeconds(remaining);
      if (remaining === 0) {
        setTimerRunning(false);
        restEndTimeRef.current = 0;
        triggerSuccess();
      }
    }, 500);
    return () => clearInterval(timer);
  }, [timerRunning]);

  const handleStartSession = async (exercise, queueItem = null) => {
    triggerImpact(Haptics.ImpactFeedbackStyle.Medium);
    const hint = getOverloadHint(exercise.id, queueItem);
    const initialWeight =
      Number.isFinite(Number(hint?.suggestedWeight)) && Number(hint?.suggestedWeight) >= 0
        ? Number(hint.suggestedWeight)
        : 40;
    const initialReps =
      Number.isFinite(Number(hint?.suggestedReps)) && Number(hint?.suggestedReps) >= 1
        ? Math.round(Number(hint.suggestedReps))
        : 10;

    setWeightKg(initialWeight);
    setReps(initialReps);
    setActiveExercise(exercise);
    setActiveSessionId(null);
    setSets([]);
    setSyncNote('');
    setRestSeconds(60);
    setTimerRunning(false);
    setStartingSession(true);

    const initPromise = (async () => {
      try {
        await ensureGuestSession();
        const session = await apiFetch('/workouts/sessions', {
          method: 'POST',
          timeoutMs: 6000,
          body: JSON.stringify({ name: dayTitle || exercise.name, planId: 0 }),
        });
        const sid = session?.id || null;
        setActiveSessionId(sid);
        return sid;
      } catch {
        setActiveSessionId(null);
        return null;
      } finally {
        setStartingSession(false);
        if (sessionInitPromiseRef.current === initPromise) {
          sessionInitPromiseRef.current = null;
        }
      }
    })();

    sessionInitPromiseRef.current = initPromise;
    await initPromise;
  };

  const handleLogSet = async () => {
    if (!activeExercise || logInFlightRef.current || isLoggingSet) return;
    logInFlightRef.current = true;
    setIsLoggingSet(true);
    setSyncNote('Saving set...');

    const safeWeight =
      Number.isFinite(Number(weightKg)) && Number(weightKg) >= 0
        ? Number(weightKg)
        : 0;
    const safeReps =
      Number.isFinite(Number(reps)) && Number(reps) >= 1
        ? Math.round(Number(reps))
        : 1;

    const tempId = `opt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setSets((prev) => [
      ...prev,
      {
        id: tempId,
        serverId: null,
        weightKg: safeWeight,
        reps: safeReps,
        exerciseName: activeExercise.name,
        isPR: false,
        pendingSync: true,
        queuedOffline: false,
      },
    ]);
    startRestCountdown(60);

    try {
      let sid = activeSessionId;
      if (!sid && sessionInitPromiseRef.current) {
        try {
          sid = await sessionInitPromiseRef.current;
        } catch {
          sid = null;
        }
      }
      if (!sid) {
        try {
          await ensureGuestSession();
          const session = await apiFetch('/workouts/sessions', {
            method: 'POST',
            timeoutMs: 6000,
            body: JSON.stringify({ name: dayTitle || activeExercise.name, planId: 0 }),
          });
          sid = session?.id || null;
          setActiveSessionId(sid);
        } catch {
          sid = null;
        }
      }

      if (sid) {
        const persisted = await apiFetch(`/workouts/sessions/${sid}/sets`, {
          method: 'POST',
          timeoutMs: 6000,
          body: JSON.stringify({
            exerciseId: activeExercise.id,
            reps: safeReps,
            weight: safeWeight,
          }),
        });
        setSets((prev) =>
          prev.map((item) =>
            item.id === tempId
              ? {
                  ...item,
                  id: persisted?.id ? `s-${persisted.id}` : tempId,
                  serverId: persisted?.id || null,
                  isPR: Boolean(persisted?.isPR),
                  pendingSync: false,
                  queuedOffline: false,
                }
              : item
          )
        );
        setSyncNote(persisted?.isPR ? 'Saved to SQLite — New PR!' : 'Saved to SQLite');
        queryClient.invalidateQueries({ queryKey: ['workoutProgress'] });
        queryClient.invalidateQueries({ queryKey: ['workoutSplits'] });
        queryClient.invalidateQueries({ queryKey: ['workoutSessions'] });
      } else {
        throw new Error('Offline session');
      }
      triggerSuccess();
    } catch {
      const updatedQueue = await enqueueWorkoutSet({
        localId: `q-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        sessionId: activeSessionId || null,
        sessionName: dayTitle || activeExercise.name,
        exerciseId: activeExercise.id,
        exerciseName: activeExercise.name,
        reps: safeReps,
        weightKg: safeWeight,
        createdAt: new Date().toISOString(),
      });
      setQueuedCount(updatedQueue.length);
      setSets((prev) =>
        prev.map((item) =>
          item.id === tempId
            ? { ...item, pendingSync: false, queuedOffline: true }
            : item
        )
      );
      setSyncNote('Queued offline — will sync automatically');
      triggerImpact(Haptics.ImpactFeedbackStyle.Light);
    } finally {
      logInFlightRef.current = false;
      setIsLoggingSet(false);
    }
  };

  const handleDeleteSet = async (entry) => {
    triggerImpact();
    setSets((prev) => prev.filter((s) => s.id !== entry.id));
    if (entry.serverId) {
      try {
        await apiFetch(`/workouts/sets/${entry.serverId}`, { method: 'DELETE' });
        queryClient.invalidateQueries({ queryKey: ['workoutProgress'] });
        queryClient.invalidateQueries({ queryKey: ['workoutSplits'] });
        queryClient.invalidateQueries({ queryKey: ['workoutSessions'] });
      } catch {
        // Ignore network error on delete fallback
      }
    }
  };

  const handleCompleteWorkout = async () => {
    if (completingSession) return;
    setCompletingSession(true);
    try {
      if (activeSessionId) {
        const completed = await apiFetch(`/workouts/sessions/${activeSessionId}/complete`, {
          method: 'POST',
        });
        setCompletionSummary({
          name: completed?.name || activeExercise?.name || 'Workout Session',
          durationMinutes: completed?.durationMinutes || 1,
          totalSets: completed?.totalSets ?? sets.length,
          totalVolume: Math.round(Number(completed?.totalWeight || 0)),
          prCount: sets.filter((s) => s.isPR).length,
        });
        queryClient.invalidateQueries({ queryKey: ['workoutSessions'] });
        queryClient.invalidateQueries({ queryKey: ['workoutProgress'] });
      } else {
        const vol = sets.reduce((sum, s) => sum + s.weightKg * s.reps, 0);
        setCompletionSummary({
          name: activeExercise?.name || 'Workout Session',
          durationMinutes: 1,
          totalSets: sets.length,
          totalVolume: Math.round(vol),
          prCount: sets.filter((s) => s.isPR).length,
        });
      }
      const summaryText = `${activeExercise?.name || 'Workout'} · ${sets.length} set(s)`;
      saveCachedHomeSnapshot({ recentWorkoutSummary: `Last workout: ${summaryText}` }).catch(() => {});
      triggerSuccess();
    } catch {
      const vol = sets.reduce((sum, s) => sum + s.weightKg * s.reps, 0);
      setCompletionSummary({
        name: activeExercise?.name || 'Workout Session',
        durationMinutes: 1,
        totalSets: sets.length,
        totalVolume: Math.round(vol),
        prCount: sets.filter((s) => s.isPR).length,
      });
      saveCachedHomeSnapshot({
        recentWorkoutSummary: `Last workout: ${activeExercise?.name || 'Workout'} · ${sets.length} set(s)`,
      }).catch(() => {});
    } finally {
      setCompletingSession(false);
      setActiveExercise(null);
      setActiveSessionId(null);
      setSets([]);
      setTimerRunning(false);
      setRestSeconds(60);
    }
  };

  const Wrapper = embedded ? View : SafeAreaView;
  const wrapperProps = embedded ? { style: styles.container } : { style: styles.container, edges: ['top'] };

  if (activeExercise) {
    const activeHint = getOverloadHint(activeExercise.id);
    return (
      <Wrapper {...wrapperProps}>
        <FlatList
          data={sets}
          keyExtractor={(item) => item.id}
          contentContainerStyle={[
            styles.activeListContent,
            { paddingBottom: Math.max(insets.bottom + 156, 168) },
          ]}
          ListHeaderComponent={
            <View style={styles.activeHeaderGap}>
              <FloatingCard style={styles.activeCard}>
                <View style={styles.cardHeader}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.categoryTag}>{activeExercise.category}</Text>
                    <Text style={styles.title}>{activeExercise.name}</Text>
                  </View>
                  <NeuCircleButton
                    onPress={() => setDemoExercise(activeExercise)}
                    accessibilityLabel={`Form demo for ${activeExercise.name}`}
                    icon={<Ionicons name="play-circle-outline" size={22} color={COLORS.coral} />}
                  />
                  <NeuCircleButton
                    onPress={() => {
                      setActiveExercise(null);
                      setActiveSessionId(null);
                      setSets([]);
                      setTimerRunning(false);
                      setRestSeconds(60);
                    }}
                    accessibilityLabel="Close active workout"
                    icon={<Ionicons name="close" size={20} color={COLORS.coral} />}
                  />
                </View>

                <View style={styles.statusSlot}>
                  {syncNote ? (
                    <View style={styles.syncToast}>
                      <Ionicons
                        name={isLoggingSet ? 'sync-outline' : 'checkmark-circle-outline'}
                        size={15}
                        color={COLORS.coral}
                      />
                      <Text style={styles.syncHint} numberOfLines={1}>
                        {syncNote}
                      </Text>
                    </View>
                  ) : activeHint ? (
                    <View style={styles.syncToast}>
                      <Ionicons name="trending-up" size={15} color={COLORS.coral} />
                      <Text style={styles.hintBannerText} numberOfLines={1}>
                        {activeHint.label}
                      </Text>
                    </View>
                  ) : (
                    <View style={styles.syncToastPlaceholder}>
                      <Ionicons name="checkmark-done-outline" size={15} color={COLORS.textMuted} />
                      <Text style={styles.placeholderStatusText} numberOfLines={1}>
                        Ready to log working set
                      </Text>
                    </View>
                  )}
                </View>

                <View style={styles.rotaryRow}>
                  <GradientRing
                    progress={Math.min(1, restSeconds / 120)}
                    size={108}
                    strokeWidth={10}
                    valueText={`${restSeconds}s`}
                    label={timerRunning ? 'Resting' : 'Rest Ready'}
                  />
                  <View style={styles.rotaryControls}>
                    <NeuCircleButton
                      label="-15"
                      onPress={() => {
                        triggerImpact();
                        const next = Math.max(0, restSeconds - 15);
                        if (timerRunning) {
                          startRestCountdown(next);
                        } else {
                          setRestSeconds(next);
                        }
                      }}
                      accessibilityLabel="Subtract 15 seconds"
                    />
                    <NeuCircleButton
                      variant="gradient"
                      onPress={() => {
                        triggerImpact(Haptics.ImpactFeedbackStyle.Medium);
                        if (timerRunning) {
                          const left = restEndTimeRef.current > 0
                            ? Math.max(0, Math.ceil((restEndTimeRef.current - Date.now()) / 1000))
                            : restSeconds;
                          restEndTimeRef.current = 0;
                          setRestSeconds(left);
                          setTimerRunning(false);
                        } else {
                          startRestCountdown(restSeconds > 0 ? restSeconds : 60);
                        }
                      }}
                      accessibilityLabel={timerRunning ? 'Pause rest timer' : 'Start rest timer'}
                      icon={
                        <Ionicons
                          name={timerRunning ? 'pause' : 'play'}
                          size={20}
                          color={COLORS.textOnNavy}
                        />
                      }
                    />
                    <NeuCircleButton
                      label="+30"
                      onPress={() => {
                        triggerImpact();
                        const next = Math.min(180, restSeconds + 30);
                        if (timerRunning) {
                          startRestCountdown(next);
                        } else {
                          setRestSeconds(next);
                        }
                      }}
                      accessibilityLabel="Add 30 seconds"
                    />
                  </View>
                </View>

                <View style={styles.stepperRow}>
                  <InsetRow style={styles.stepperBox}>
                    <Text style={styles.stepperLabel}>Weight (kg)</Text>
                    <View style={styles.stepperControls}>
                      <NeuCircleButton
                        size={48}
                        label="-"
                        onPress={() => {
                          triggerImpact();
                          setWeightKg((w) => Math.max(0, w - 2.5));
                        }}
                        accessibilityLabel="Decrease weight"
                      />
                      <Text style={styles.stepperValue} numberOfLines={1} adjustsFontSizeToFit>
                        {weightKg}
                      </Text>
                      <NeuCircleButton
                        size={48}
                        label="+"
                        onPress={() => {
                          triggerImpact();
                          setWeightKg((w) => w + 2.5);
                        }}
                        accessibilityLabel="Increase weight"
                      />
                    </View>
                  </InsetRow>

                  <InsetRow style={styles.stepperBox}>
                    <Text style={styles.stepperLabel}>Reps</Text>
                    <View style={styles.stepperControls}>
                      <NeuCircleButton
                        size={48}
                        label="-"
                        onPress={() => {
                          triggerImpact();
                          setReps((r) => Math.max(1, r - 1));
                        }}
                        accessibilityLabel="Decrease reps"
                      />
                      <Text style={styles.stepperValue} numberOfLines={1} adjustsFontSizeToFit>
                        {reps}
                      </Text>
                      <NeuCircleButton
                        size={48}
                        label="+"
                        onPress={() => {
                          triggerImpact();
                          setReps((r) => r + 1);
                        }}
                        accessibilityLabel="Increase reps"
                      />
                    </View>
                  </InsetRow>
                </View>

                <View style={styles.activeActionRow}>
                  <GradientPillButton
                    title="Log Set"
                    accessibilityLabel="Log Set"
                    onPress={handleLogSet}
                    loading={isLoggingSet}
                    loadingLabel="Saving..."
                    style={{ flex: 1 }}
                  />
                  {sets.length > 0 ? (
                    <Pressable
                      onPress={handleCompleteWorkout}
                      disabled={completingSession}
                      accessibilityRole="button"
                      accessibilityLabel="Complete workout session"
                      style={[styles.completeBtn, completingSession && { opacity: 0.6 }]}
                    >
                      <Text style={styles.completeBtnText}>
                        {completingSession ? 'Saving...' : 'Complete'}
                      </Text>
                    </Pressable>
                  ) : null}
                </View>
              </FloatingCard>

              <HeroFloatingCard style={styles.setListHeaderCard}>
                <Text style={styles.navyListTitle}>Logged Sets ({sets.length})</Text>
                {sets.length === 0 ? (
                  <Text style={styles.emptyNavyText}>
                    Tap Log Set above to record your first working set.
                  </Text>
                ) : null}
              </HeroFloatingCard>
            </View>
          }
          renderItem={({ item, index }) => {
            const badge = BADGE_LETTERS[index % BADGE_LETTERS.length];
            return (
              <HeroFloatingCard style={styles.navySetRow}>
                <LinearGradient colors={COLORS.gradient} style={styles.badgeCircle}>
                  <Text style={styles.badgeText}>{badge}</Text>
                </LinearGradient>
                <View style={{ flex: 1 }}>
                  <Text style={styles.setTitle}>
                    Set {index + 1}
                    {item.isPR ? ' · PR' : item.pendingSync ? ' · Saving...' : item.queuedOffline ? ' · Queued' : ''}
                  </Text>
                  <Text style={styles.setDetail}>
                    {item.weightKg} kg × {item.reps} reps
                  </Text>
                </View>
                <Text style={styles.setVolume}>{Math.round(item.weightKg * item.reps)} kg</Text>
                <Pressable
                  onPress={() => handleDeleteSet(item)}
                  accessibilityRole="button"
                  accessibilityLabel={`Delete set ${index + 1}`}
                  style={styles.deleteSetBtn}
                >
                  <Ionicons name="trash-outline" size={16} color={COLORS.coral} />
                </Pressable>
              </HeroFloatingCard>
            );
          }}
          ItemSeparatorComponent={() => <View style={{ height: 10 }} />}
        />

        <ExerciseFormModal
          visible={Boolean(demoExercise)}
          exercise={demoExercise}
          onClose={() => setDemoExercise(null)}
        />
      </Wrapper>
    );
  }

  return (
    <Wrapper {...wrapperProps}>
      <View style={styles.listPadding}>
        <FadeSlideSection>
          {!embedded ? (
            <View style={styles.headerRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.pageTitle}>Workouts</Text>
                <Text style={styles.pageSubtitle}>
                  {exercises.length || 42} exercises · Progressive Overload
                </Text>
              </View>
            </View>
          ) : null}

          {isOffline ? (
            <View style={styles.offlinePill}>
              <Ionicons name="cloud-offline-outline" size={14} color={COLORS.amber} />
              <Text style={styles.offlinePillText}>
                Offline mode · Cached catalog ready
              </Text>
            </View>
          ) : null}

          <NeuInput
            value={search}
            onChangeText={setSearch}
            placeholder="Search chest, pull, legs, squat..."
            leftElement={<Ionicons name="search" size={17} color={COLORS.textMuted} />}
            style={styles.searchBox}
          />

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.filterRow}
          >
            {MUSCLE_FILTERS.map((filter) => {
              const active = muscleFilter === filter.key;
              return (
                <Pressable
                  key={filter.key}
                  onPress={() => {
                    triggerImpact();
                    setMuscleFilter(filter.key);
                  }}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  accessibilityLabel={`Filter exercises by ${filter.label}`}
                  style={[
                    styles.filterPill,
                    active ? styles.filterPillActive : [styles.filterPillInactive, FLOATING_BORDER],
                  ]}
                >
                  <Text style={active ? styles.filterTextActive : styles.filterTextInactive}>
                    {filter.label}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        </FadeSlideSection>

        {dayQueue.length > 0 ? (
          <HeroFloatingCard animated style={styles.queueCard}>
            <View style={styles.queueHeader}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={styles.queueLabel}>Split Day Queue</Text>
                <Text style={styles.queueTitle}>{dayTitle}</Text>
              </View>
              <View style={styles.queueActions}>
                <Pressable
                  onPress={() => {
                    setShowAllLibrary((prev) => !prev);
                    setMuscleFilter('all');
                  }}
                  accessibilityRole="button"
                  accessibilityLabel={showAllLibrary ? 'Show split day exercises' : 'Browse all exercises'}
                  style={styles.clearQueueBtn}
                >
                  <Text style={styles.clearQueueText}>
                    {showAllLibrary ? 'Split Day' : 'All Lifts'}
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() => {
                    setDayQueue([]);
                    setDayTitle('');
                    setShowAllLibrary(false);
                  }}
                  accessibilityRole="button"
                  accessibilityLabel="Clear split day queue"
                  style={styles.clearQueueBtn}
                >
                  <Text style={styles.clearQueueText}>Clear</Text>
                </Pressable>
              </View>
            </View>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.queueChipRow}
            >
              {dayQueue.map((qItem, idx) => {
                const targetText = formatNextTarget(qItem.nextTarget);
                return (
                  <Pressable
                    key={`${qItem.id}-${idx}`}
                    onPress={() => handleStartSession(qItem, qItem)}
                    accessibilityRole="button"
                    accessibilityLabel={`Start ${qItem.name}`}
                    style={styles.queueItemChip}
                  >
                    <Text style={styles.queueItemName} numberOfLines={1}>
                      {idx + 1}. {qItem.name}
                    </Text>
                    <Text style={styles.queueItemMeta}>
                      {qItem.targetSets}×{qItem.targetReps} · {targetText || 'Tap to log'}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          </HeroFloatingCard>
        ) : null}

        {isLoading ? (
          <WorkoutListSkeleton />
        ) : isError ? (
          <FloatingCard style={styles.stateCard}>
            <Text style={styles.errorText}>
              {String(error?.message || '').includes('Exception')
                ? 'Offline · Using local exercise catalog.'
                : error?.message || 'Could not load exercise library.'}
            </Text>
            <GradientPillButton title="Retry" onPress={refetch} />
          </FloatingCard>
        ) : (
          <FlatList
            data={displayedExercises}
            keyExtractor={(item, idx) => `${String(item.id)}-${idx}`}
            showsVerticalScrollIndicator={false}
            contentContainerStyle={[
              styles.catalogContent,
              { paddingBottom: Math.max(insets.bottom + 156, 168) },
            ]}
            renderItem={({ item, index }) => {
              const badge = BADGE_LETTERS[index % BADGE_LETTERS.length];
              const hint = getOverloadHint(item.id, item._queueItem || null);
              return (
                <FloatingCard style={styles.exerciseCard}>
                  <View style={styles.exerciseRow}>
                    <Pressable
                      onPress={() => handleStartSession(item)}
                      accessibilityRole="button"
                      accessibilityLabel={`Start ${item.name} workout`}
                      style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12 }}
                    >
                      <LinearGradient colors={COLORS.gradient} style={styles.badgeCircle}>
                        <Text style={styles.badgeText}>{badge}</Text>
                      </LinearGradient>
                      <View style={styles.exerciseInfo}>
                        <Text style={styles.exerciseName}>{item.name}</Text>
                        <Text style={styles.exerciseMeta}>
                          {item.category} · {item.difficulty || 'intermediate'} ·{' '}
                          {item.equipment || 'bodyweight'}
                        </Text>
                        {hint ? (
                          <Text style={styles.overloadInline}>{hint.label}</Text>
                        ) : null}
                      </View>
                    </Pressable>
                    <Pressable
                      onPress={() => setDemoExercise(item)}
                      hitSlop={6}
                      accessibilityRole="button"
                      accessibilityLabel={`Form demo for ${item.name}`}
                      style={styles.demoIconBtn}
                    >
                      <Ionicons name="play-circle-outline" size={22} color={COLORS.coral} />
                    </Pressable>
                    <Pressable
                      onPress={() => handleStartSession(item)}
                      hitSlop={6}
                      accessibilityRole="button"
                      accessibilityLabel={`Open ${item.name}`}
                      style={{ minWidth: 24, minHeight: 48, justifyContent: 'center', alignItems: 'center' }}
                    >
                      <Ionicons name="chevron-forward" size={18} color={COLORS.coral} />
                    </Pressable>
                  </View>
                </FloatingCard>
              );
            }}
            ListEmptyComponent={
              <FloatingCard style={styles.stateCard}>
                <Text style={styles.stateText}>
                  No exercises match "{search || muscleFilter}".
                </Text>
              </FloatingCard>
            }
            ListFooterComponent={
              recentSessions.length > 0 ? (
                <FloatingCard style={styles.historyCard}>
                  <View style={styles.historyHeader}>
                    <Text style={styles.historyTitle}>Recent Sessions</Text>
                    {typeof onSwitchTrainTab === 'function' ? (
                      <Pressable
                        onPress={() => onSwitchTrainTab('progress')}
                        accessibilityRole="button"
                        accessibilityLabel="Open overload charts"
                        style={styles.historyLinkBtn}
                      >
                        <Text style={styles.historyLink}>Overload Charts →</Text>
                      </Pressable>
                    ) : null}
                  </View>
                  {recentSessions.slice(0, 4).map((sess) => (
                    <InsetRow key={sess.id} style={styles.historyRow}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.historyName}>{sess.name}</Text>
                        <Text style={styles.historyMeta}>
                          {String(sess.date || '').slice(0, 10)} · {sess.totalSets} sets ·{' '}
                          {sess.durationMinutes ? `${sess.durationMinutes} min` : sess.status}
                        </Text>
                      </View>
                      <Text style={styles.historyVol}>
                        {Math.round(Number(sess.totalWeight || 0))} kg
                      </Text>
                    </InsetRow>
                  ))}
                </FloatingCard>
              ) : null
            }
          />
        )}
      </View>

      <Modal
        visible={Boolean(completionSummary)}
        transparent
        animationType="fade"
        onRequestClose={() => setCompletionSummary(null)}
      >
        <Pressable
          style={styles.modalBackdrop}
          onPress={() => setCompletionSummary(null)}
        >
          <Pressable onPress={() => {}} style={styles.modalWrap}>
            <HeroFloatingCard style={styles.summaryCard}>
              <Text style={styles.summaryEyebrow}>Workout Complete</Text>
              <Text style={styles.summaryTitle}>{completionSummary?.name}</Text>
              <View style={styles.summaryGrid}>
                <View style={styles.summaryCell}>
                  <Text style={styles.summaryVal} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>
                    {completionSummary?.durationMinutes}m
                  </Text>
                  <Text style={styles.summaryLbl} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>
                    Duration
                  </Text>
                </View>
                <View style={styles.summaryCell}>
                  <Text style={styles.summaryVal} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>
                    {completionSummary?.totalSets}
                  </Text>
                  <Text style={styles.summaryLbl} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>
                    Sets
                  </Text>
                </View>
                <View style={styles.summaryCell}>
                  <Text
                    style={[styles.summaryVal, { color: COLORS.amber }]}
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    minimumFontScale={0.75}
                  >
                    {completionSummary?.totalVolume} kg
                  </Text>
                  <Text style={styles.summaryLbl} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>
                    Volume
                  </Text>
                </View>
              </View>
              <GradientPillButton
                title="Done"
                onPress={() => setCompletionSummary(null)}
              />
            </HeroFloatingCard>
          </Pressable>
        </Pressable>
      </Modal>

      <ExerciseFormModal
        visible={Boolean(demoExercise)}
        exercise={demoExercise}
        onClose={() => setDemoExercise(null)}
        onStartWorkout={(ex) => handleStartSession(ex)}
      />
    </Wrapper>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.canvas,
  },
  listPadding: {
    flex: 1,
    paddingHorizontal: SCREEN_PAD,
    paddingTop: 6,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  pageTitle: {
    fontSize: 26,
    fontWeight: '800',
    color: COLORS.textPrimary,
  },
  pageSubtitle: {
    fontSize: 13,
    color: COLORS.textMuted,
    marginTop: 2,
  },
  searchBox: {
    marginBottom: 10,
  },
  offlinePill: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 6,
    backgroundColor: COLORS.navy,
    borderRadius: RADII.pill,
    paddingHorizontal: 12,
    paddingVertical: 6,
    marginBottom: 8,
  },
  offlinePillText: {
    color: COLORS.textOnNavy,
    fontSize: 12,
    fontWeight: '700',
  },
  demoIconBtn: {
    minWidth: 48,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  filterRow: {
    gap: 8,
    paddingBottom: 10,
  },
  filterPill: {
    minWidth: 48,
    minHeight: 48,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: RADII.pill,
  },
  filterPillActive: {
    backgroundColor: COLORS.navy,
  },
  filterPillInactive: {
    backgroundColor: COLORS.surface,
  },
  filterTextActive: {
    color: COLORS.textOnNavy,
    fontSize: 12,
    fontWeight: '700',
  },
  filterTextInactive: {
    color: COLORS.textMuted,
    fontSize: 12,
    fontWeight: '700',
  },
  queueCard: {
    marginBottom: 12,
    paddingVertical: 14,
    paddingHorizontal: 16,
  },
  queueHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
    marginBottom: 10,
  },
  queueLabel: {
    color: COLORS.amber,
    fontSize: 11,
    fontWeight: '700',
  },
  queueTitle: {
    color: COLORS.textOnNavy,
    fontSize: 16,
    fontWeight: '800',
  },
  queueActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  clearQueueBtn: {
    minWidth: 48,
    minHeight: 48,
    paddingHorizontal: 12,
    borderRadius: RADII.pill,
    backgroundColor: 'rgba(255,255,255,0.1)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  clearQueueText: {
    color: COLORS.textMutedOnNavy,
    fontSize: 12,
    fontWeight: '700',
  },
  queueChipRow: {
    gap: 8,
  },
  queueItemChip: {
    backgroundColor: COLORS.navySecondary,
    borderRadius: RADII.sm,
    paddingHorizontal: 12,
    paddingVertical: 9,
    minWidth: 158,
    maxWidth: 210,
  },
  queueItemName: {
    color: COLORS.textOnNavy,
    fontSize: 13,
    fontWeight: '700',
  },
  queueItemMeta: {
    color: COLORS.amber,
    fontSize: 11,
    fontWeight: '600',
    marginTop: 2,
    ...TABULAR_NUMS,
  },
  catalogContent: {
    gap: 10,
    paddingBottom: 168,
    width: '100%',
    maxWidth: 1440,
    alignSelf: 'center',
  },
  exerciseCard: {
    padding: 14,
  },
  exerciseRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  badgeCircle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: {
    color: COLORS.textOnNavy,
    fontWeight: '800',
    fontSize: 14,
  },
  exerciseInfo: {
    flex: 1,
  },
  exerciseName: {
    color: COLORS.textPrimary,
    fontSize: 15,
    fontWeight: '700',
  },
  exerciseMeta: {
    color: COLORS.textMuted,
    fontSize: 12,
    marginTop: 2,
    textTransform: 'capitalize',
  },
  overloadInline: {
    color: COLORS.coral,
    fontSize: 11,
    fontWeight: '700',
    marginTop: 4,
    ...TABULAR_NUMS,
  },
  stateCard: {
    alignItems: 'center',
    gap: 12,
  },
  stateText: {
    color: COLORS.textMuted,
    fontSize: 14,
    textAlign: 'center',
  },
  errorText: {
    color: COLORS.danger,
    fontSize: 14,
    textAlign: 'center',
  },
  historyCard: {
    gap: 10,
    marginTop: 4,
  },
  historyHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  historyTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: COLORS.textPrimary,
  },
  historyLinkBtn: {
    minWidth: 48,
    minHeight: 48,
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
  historyLink: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.coral,
  },
  historyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  historyName: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  historyMeta: {
    fontSize: 11,
    color: COLORS.textMuted,
    marginTop: 2,
    ...TABULAR_NUMS,
  },
  historyVol: {
    fontSize: 13,
    fontWeight: '800',
    color: COLORS.coral,
    ...TABULAR_NUMS,
  },
  activeListContent: {
    padding: SCREEN_PAD,
    paddingBottom: 168,
    width: '100%',
    maxWidth: 1440,
    alignSelf: 'center',
  },
  activeHeaderGap: {
    gap: SECTION_GAP,
    marginBottom: 10,
  },
  activeCard: {
    gap: 14,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  categoryTag: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.coral,
    textTransform: 'capitalize',
  },
  title: {
    fontSize: 21,
    fontWeight: '800',
    color: COLORS.textPrimary,
    marginTop: 2,
  },
  statusSlot: {
    minHeight: 38,
    justifyContent: 'center',
  },
  hintBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  hintBannerText: {
    color: COLORS.textPrimary,
    fontSize: 12,
    fontWeight: '700',
    flex: 1,
    ...TABULAR_NUMS,
  },
  syncToast: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: 38,
    backgroundColor: COLORS.inset,
    borderRadius: RADII.sm,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  syncToastPlaceholder: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: 38,
    backgroundColor: COLORS.inset,
    borderRadius: RADII.sm,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  placeholderStatusText: {
    flex: 1,
    fontSize: 12,
    color: COLORS.textMuted,
    fontWeight: '600',
  },
  syncHint: {
    flex: 1,
    fontSize: 12,
    color: COLORS.coral,
    fontWeight: '700',
  },
  rotaryRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  rotaryControls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  stepperRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: GRID_GAP,
  },
  stepperBox: {
    flex: 1,
    minWidth: 140,
    alignItems: 'center',
  },
  stepperLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.textMuted,
    marginBottom: 8,
  },
  stepperControls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  stepperValue: {
    fontSize: 18,
    fontWeight: '800',
    color: COLORS.textPrimary,
    minWidth: 36,
    textAlign: 'center',
    ...TABULAR_NUMS,
  },
  activeActionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  completeBtn: {
    backgroundColor: COLORS.navy,
    borderRadius: RADII.pill,
    paddingHorizontal: 18,
    minWidth: 48,
    minHeight: 48,
    justifyContent: 'center',
    alignItems: 'center',
  },
  completeBtnText: {
    color: COLORS.textOnNavy,
    fontSize: 14,
    fontWeight: '700',
  },
  setListHeaderCard: {
    paddingVertical: 14,
  },
  navyListTitle: {
    color: COLORS.textOnNavy,
    fontSize: 16,
    fontWeight: '700',
  },
  emptyNavyText: {
    color: COLORS.textMutedOnNavy,
    fontSize: 13,
    marginTop: 4,
  },
  navySetRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
  },
  setTitle: {
    color: COLORS.textOnNavy,
    fontSize: 15,
    fontWeight: '700',
  },
  setDetail: {
    color: COLORS.textMutedOnNavy,
    fontSize: 13,
    marginTop: 2,
    ...TABULAR_NUMS,
  },
  setVolume: {
    color: COLORS.amber,
    fontSize: 14,
    fontWeight: '800',
    ...TABULAR_NUMS,
  },
  deleteSetBtn: {
    minWidth: 48,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
    justifyContent: 'center',
    padding: SCREEN_PAD,
  },
  modalWrap: {
    width: '100%',
    maxWidth: 420,
    alignSelf: 'center',
  },
  summaryCard: {
    gap: 14,
    padding: 20,
  },
  summaryEyebrow: {
    color: COLORS.amber,
    fontSize: 12,
    fontWeight: '700',
  },
  summaryTitle: {
    color: COLORS.textOnNavy,
    fontSize: 22,
    fontWeight: '800',
  },
  summaryGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  summaryCell: {
    flex: 1,
    minWidth: 84,
    backgroundColor: COLORS.navySecondary,
    borderRadius: RADII.sm,
    paddingVertical: 12,
    paddingHorizontal: 8,
    alignItems: 'center',
  },
  summaryVal: {
    color: COLORS.textOnNavy,
    fontSize: 18,
    fontWeight: '800',
    ...TABULAR_NUMS,
  },
  summaryLbl: {
    color: COLORS.textMutedOnNavy,
    fontSize: 11,
    marginTop: 2,
  },
});
