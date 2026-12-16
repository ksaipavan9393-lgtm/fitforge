import React, { useMemo, useState } from 'react';
import {
  KeyboardAvoidingView,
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
import { apiFetch } from '../config/api';
import { fetchExercisesCatalog, OFFLINE_EXERCISES } from '../utils/catalogCache';
import { getCachedWorkoutSplits, saveCachedWorkoutSplits } from '../utils/storage';
import ExerciseFormModal from '../components/ExerciseFormModal';
import {
  FadeSlideSection,
  GradientPillButton,
  NeuCard,
  NeuCircleButton,
  NeuInput,
} from '../components/TactileUI';
import { WorkoutListSkeleton } from '../components/SkeletonLoader';
import { COLORS, NAVY_SHADOW, NEU_SHADOW_SM, RADII, TABULAR_NUMS } from '../theme/tokens';

const WEEK_DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

const FALLBACK_PRESET = {
  id: -1,
  name: '5-Day Hybrid Split',
  description: 'Mon Pull · Tue Push · Wed Legs & Core · Thu Rest · Fri Chest & Back · Sat Arms & Shoulders',
  isPreset: true,
  days: [
    { dayName: 'Mon', focus: 'Pull', isRestDay: false, exercises: [] },
    { dayName: 'Tue', focus: 'Push', isRestDay: false, exercises: [] },
    { dayName: 'Wed', focus: 'Legs & Core', isRestDay: false, exercises: [] },
    { dayName: 'Thu', focus: 'Rest', isRestDay: true, exercises: [] },
    { dayName: 'Fri', focus: 'Chest & Back', isRestDay: false, exercises: [] },
    { dayName: 'Sat', focus: 'Arms & Shoulders', isRestDay: false, exercises: [] },
    { dayName: 'Sun', focus: 'Rest', isRestDay: true, exercises: [] },
  ],
};

export default function SplitPlannerScreen({
  navigation,
  embedded = false,
  onStartDayWorkout,
}) {
  const insets = useSafeAreaInsets();
  const queryClient = useQueryClient();
  const [selectedSplitId, setSelectedSplitId] = useState(null);
  const [selectedDay, setSelectedDay] = useState('Mon');

  const [builderOpen, setBuilderOpen] = useState(false);
  const [editingSplitId, setEditingSplitId] = useState(null);
  const [splitName, setSplitName] = useState('');
  const [builderDay, setBuilderDay] = useState('Mon');
  const [customDays, setCustomDays] = useState(() =>
    WEEK_DAYS.reduce((acc, d) => ({ ...acc, [d]: { isRestDay: d === 'Thu' || d === 'Sun', exercises: [] } }), {})
  );
  const [exSearch, setExSearch] = useState('');
  const [savingSplit, setSavingSplit] = useState(false);
  const [builderError, setBuilderError] = useState('');
  const [demoExercise, setDemoExercise] = useState(null);

  const openFormDemo = (ex) => {
    const match =
      exercises.find((c) => c.id === ex.exerciseId) ||
      exercises.find(
        (c) => (c.name || '').toLowerCase() === (ex.exerciseName || '').toLowerCase()
      );
    setDemoExercise(
      match || {
        id: ex.exerciseId,
        name: ex.exerciseName,
        category: ex.category,
        targetSets: String(ex.targetSets || 3),
        targetReps: String(ex.targetReps || 10),
      }
    );
  };

  const { data: exercises = [] } = useQuery({
    queryKey: ['exercises'],
    queryFn: () => fetchExercisesCatalog(queryClient),
    initialData: OFFLINE_EXERCISES,
    initialDataUpdatedAt: 0,
  });

  const { data: splits = [], isLoading } = useQuery({
    queryKey: ['workoutSplits'],
    retry: false,
    queryFn: async () => {
      try {
        const res = await apiFetch('/workouts/splits', { timeoutMs: 5000 });
        if (Array.isArray(res) && res.length > 0) {
          saveCachedWorkoutSplits(res).catch(() => {});
          return res;
        }
        return [FALLBACK_PRESET];
      } catch {
        const cached = await getCachedWorkoutSplits().catch(() => []);
        return cached.length > 0 ? cached : [FALLBACK_PRESET];
      }
    },
  });

  const activeSplit = useMemo(() => {
    const list = splits.length > 0 ? splits : [FALLBACK_PRESET];
    if (selectedSplitId !== null) {
      const found = list.find((s) => s.id === selectedSplitId);
      if (found) return found;
    }
    return list[0];
  }, [splits, selectedSplitId]);

  const activeDayObj = useMemo(() => {
    const days = activeSplit?.days || [];
    return days.find((d) => d.dayName === selectedDay) || days[0];
  }, [activeSplit, selectedDay]);

  const filteredCatalog = useMemo(() => {
    const q = exSearch.trim().toLowerCase();
    if (!q) return exercises.slice(0, 20);
    return exercises.filter(
      (e) =>
        (e.name || '').toLowerCase().includes(q) ||
        (e.category || '').toLowerCase().includes(q)
    );
  }, [exercises, exSearch]);

  const handleStartDayWorkout = () => {
    const dayExercises = (activeDayObj?.exercises || []).map((ex) => ({
      id: ex.exerciseId,
      name: ex.exerciseName,
      category: ex.category,
      targetSets: String(ex.targetSets || 3),
      targetReps: String(ex.targetReps || 10),
      lastWeightKg: ex.lastWeightKg,
      lastReps: ex.lastReps,
      nextTarget: ex.nextTarget,
    }));

    const payload = {
      dayQueue: dayExercises,
      dayTitle: `${activeDayObj?.dayName || ''} · ${activeDayObj?.focus || 'Training'}`,
    };

    if (typeof onStartDayWorkout === 'function') {
      onStartDayWorkout(payload);
      return;
    }

    navigation.navigate('TabNavigator', {
      screen: 'Train',
      params: {
        subTab: 'log',
        ...payload,
      },
    });
  };

  const toggleRestDayInBuilder = (day) => {
    setCustomDays((prev) => ({
      ...prev,
      [day]: { ...prev[day], isRestDay: !prev[day].isRestDay },
    }));
  };

  const addExerciseToBuilderDay = (ex) => {
    setCustomDays((prev) => {
      const dayEntry = prev[builderDay];
      if (dayEntry.exercises.some((item) => item.exerciseId === ex.id)) {
        return prev;
      }
      return {
        ...prev,
        [builderDay]: {
          isRestDay: false,
          exercises: [
            ...dayEntry.exercises,
            {
              exerciseId: ex.id,
              exerciseName: ex.name,
              sets: 3,
              reps: 10,
              weight: 20,
            },
          ],
        },
      };
    });
  };

  const updateBuilderExField = (idx, field, delta) => {
    setCustomDays((prev) => {
      const list = [...prev[builderDay].exercises];
      const item = { ...list[idx] };
      if (field === 'sets') item.sets = Math.max(1, Math.min(10, item.sets + delta));
      if (field === 'reps') item.reps = Math.max(1, Math.min(30, item.reps + delta));
      if (field === 'weight') item.weight = Math.max(0, item.weight + delta);
      list[idx] = item;
      return {
        ...prev,
        [builderDay]: { ...prev[builderDay], exercises: list },
      };
    });
  };

  const openBuilderForNew = () => {
    setEditingSplitId(null);
    setSplitName('');
    setBuilderDay('Mon');
    setCustomDays(
      WEEK_DAYS.reduce((acc, d) => ({ ...acc, [d]: { isRestDay: d === 'Thu' || d === 'Sun', exercises: [] } }), {})
    );
    setBuilderError('');
    setBuilderOpen(true);
  };

  const openBuilderForEdit = (split) => {
    setEditingSplitId(split.id);
    setSplitName(split.name || '');
    setBuilderDay('Mon');
    const nextDays = WEEK_DAYS.reduce((acc, d) => {
      const found = (split.days || []).find((x) => x.dayName === d);
      acc[d] = {
        isRestDay: found ? Boolean(found.isRestDay) : d === 'Thu' || d === 'Sun',
        exercises: (found?.exercises || []).map((ex) => ({
          exerciseId: ex.exerciseId,
          exerciseName: ex.exerciseName,
          sets: ex.targetSets || 3,
          reps: ex.targetReps || 10,
          weight: ex.startingWeightKg || 20,
        })),
      };
      return acc;
    }, {});
    setCustomDays(nextDays);
    setBuilderError('');
    setBuilderOpen(true);
  };

  const handleDeleteSplit = async (splitId) => {
    try {
      await apiFetch(`/workouts/splits/${splitId}`, { method: 'DELETE' });
      setSelectedSplitId(null);
      await queryClient.invalidateQueries({ queryKey: ['workoutSplits'] });
    } catch {
      // Ignore delete error if offline
    }
  };

  const handleSaveCustomSplit = async () => {
    if (savingSplit) return;
    setBuilderError('');
    if (!splitName.trim()) {
      setBuilderError('Enter a name for your custom split.');
      return;
    }

    const daysPayload = WEEK_DAYS.map((dayName) => {
      const entry = customDays[dayName];
      return {
        dayName,
        focus: entry.isRestDay ? 'Rest' : `${entry.exercises.length} Exercises`,
        isRestDay: entry.isRestDay || entry.exercises.length === 0,
        exercises: entry.exercises.map((e) => ({
          exerciseId: e.exerciseId,
          sets: e.sets,
          reps: e.reps,
          weight: e.weight,
        })),
      };
    });

    setSavingSplit(true);
    try {
      const isEdit = Boolean(editingSplitId);
      const endpoint = isEdit ? `/workouts/splits/${editingSplitId}` : '/workouts/splits';
      const saved = await apiFetch(endpoint, {
        method: isEdit ? 'PUT' : 'POST',
        body: JSON.stringify({
          name: splitName.trim(),
          description: 'Custom weekly split',
          days: daysPayload,
        }),
      });
      await queryClient.invalidateQueries({ queryKey: ['workoutSplits'] });
      if (saved?.id) setSelectedSplitId(saved.id);
      setBuilderOpen(false);
      setEditingSplitId(null);
      setSplitName('');
    } catch (err) {
      setBuilderError(
        err.status === 401
          ? 'Sign in on Profile to save custom splits to SQLite.'
          : err.message || 'Could not save split.'
      );
    } finally {
      setSavingSplit(false);
    }
  };

  const Wrapper = embedded ? View : SafeAreaView;
  const wrapperProps = embedded ? { style: styles.container } : { style: styles.container };

  return (
    <Wrapper {...wrapperProps}>
      <ScrollView
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: Math.max(insets.bottom + 168, 180) },
        ]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {!embedded ? (
          <View style={styles.topRow}>
            <NeuCircleButton
              onPress={() => navigation.goBack()}
              accessibilityLabel="Back"
              icon={<Ionicons name="chevron-back" size={20} color={COLORS.textPrimary} />}
            />
            <Text style={styles.screenTitle}>Split &amp; Overload</Text>
            <NeuCircleButton
              variant="gradient"
              onPress={() => navigation.navigate('Progress')}
              accessibilityLabel="View Overload Charts"
              icon={<Ionicons name="stats-chart" size={18} color={COLORS.textOnNavy} />}
            />
          </View>
        ) : null}

        <View style={styles.splitTopActions}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.splitPills}
          >
            {(splits.length > 0 ? splits : [FALLBACK_PRESET]).map((sp) => {
              const active = sp.id === activeSplit?.id;
              return (
                <Pressable
                  key={String(sp.id)}
                  onPress={() => setSelectedSplitId(sp.id)}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  accessibilityLabel={`Select split ${sp.name}`}
                  style={[
                    styles.pillBase,
                    !active && styles.pillInactive,
                    !active && NEU_SHADOW_SM,
                  ]}
                >
                  {active ? (
                    <LinearGradient colors={COLORS.gradient} style={styles.pillGrad}>
                      <Text style={styles.pillTextActive}>{sp.name}</Text>
                    </LinearGradient>
                  ) : (
                    <Text style={styles.pillText}>{sp.name}</Text>
                  )}
                </Pressable>
              );
            })}
          </ScrollView>

          <View style={styles.splitBtnRow}>
            <GradientPillButton
              title="+ Build Custom Split"
              onPress={openBuilderForNew}
              style={{ flex: 1 }}
            />
            {activeSplit && !activeSplit.isPreset && activeSplit.id > 0 ? (
              <>
                <NeuCircleButton
                  size={48}
                  onPress={() => openBuilderForEdit(activeSplit)}
                  accessibilityLabel="Edit custom split"
                  icon={<Ionicons name="create-outline" size={18} color={COLORS.textPrimary} />}
                />
                <NeuCircleButton
                  size={48}
                  onPress={() => handleDeleteSplit(activeSplit.id)}
                  accessibilityLabel="Delete custom split"
                  icon={<Ionicons name="trash-outline" size={18} color={COLORS.danger} />}
                />
              </>
            ) : null}
          </View>
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={styles.daysRow}
        >
          {WEEK_DAYS.map((day) => {
            const dayData = (activeSplit?.days || []).find((d) => d.dayName === day);
            const active = selectedDay === day;
            const isRest = dayData?.isRestDay;
            return (
              <Pressable
                key={day}
                onPress={() => setSelectedDay(day)}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                accessibilityLabel={`${day}, ${isRest ? 'Rest day' : 'Lift day'}`}
                style={[
                  styles.dayChip,
                  !active && styles.dayChipInactive,
                  !active && NEU_SHADOW_SM,
                ]}
              >
                {active ? (
                  <LinearGradient colors={COLORS.gradient} style={styles.dayChipGrad}>
                    <Text style={styles.dayTextActive}>{day}</Text>
                    <Text style={styles.daySubActive}>{isRest ? 'Rest' : 'Lift'}</Text>
                  </LinearGradient>
                ) : (
                  <View style={styles.dayChipInner}>
                    <Text style={styles.dayText}>{day}</Text>
                    <Text style={styles.daySub}>{isRest ? 'Rest' : 'Lift'}</Text>
                  </View>
                )}
              </Pressable>
            );
          })}
        </ScrollView>

        {isLoading ? (
          <WorkoutListSkeleton />
        ) : (
          <FadeSlideSection>
            <NeuCard variant="navy" style={styles.dayHeaderCard}>
              <View style={styles.dayHeaderTop}>
                <View>
                  <Text style={styles.navyEyebrow}>{activeSplit?.name}</Text>
                  <Text style={styles.dayFocusTitle}>
                    {activeDayObj?.dayName} · {activeDayObj?.focus}
                  </Text>
                </View>
                <Text style={styles.countBadge}>
                  {activeDayObj?.exercises?.length || 0} lifts
                </Text>
              </View>

              {activeDayObj?.isRestDay || (activeDayObj?.exercises || []).length === 0 ? (
                <Text style={styles.restCopy}>
                  Active recovery day: hit 8,000–10,000 steps, prioritize hydration, and let muscle fibers recover.
                </Text>
              ) : (
                <>
                  <View style={styles.dashedDivider} />
                  {(activeDayObj?.exercises || []).map((ex, idx) => (
                    <View key={`${ex.exerciseId}-${idx}`}>
                      {idx > 0 ? <View style={styles.dashedDivider} /> : null}
                      <Pressable
                        onPress={() => openFormDemo(ex)}
                        accessibilityRole="button"
                        accessibilityLabel={`View form demo for ${ex.exerciseName}`}
                        style={styles.exRow}
                      >
                        <View style={{ flex: 1, gap: 3 }}>
                          <Text style={styles.exName}>{ex.exerciseName}</Text>
                          <Text style={styles.exMeta}>
                            {ex.targetSets} sets × {ex.targetReps} reps · Week Tonnage {ex.weeklyTonnageKg} kg
                          </Text>
                          <Text style={styles.exOverload}>
                            {ex.lastWeightKg > 0
                              ? `Last: ${ex.lastWeightKg} kg × ${ex.lastReps} → Target: ${ex.nextTarget?.weightKg} kg × ${ex.nextTarget?.reps}`
                              : `Start: ${ex.startingWeightKg} kg · Target: ${ex.nextTarget?.weightKg} kg × ${ex.nextTarget?.reps}`}
                          </Text>
                        </View>
                        <View style={styles.demoPill}>
                          <Ionicons name="play-circle-outline" size={18} color={COLORS.amber} />
                          <Text style={styles.demoPillText}>Demo</Text>
                        </View>
                      </Pressable>
                    </View>
                  ))}
                </>
              )}
            </NeuCard>
          </FadeSlideSection>
        )}
      </ScrollView>

      {!isLoading && !(activeDayObj?.isRestDay || (activeDayObj?.exercises || []).length === 0) ? (
        <View
          pointerEvents="box-none"
          style={[
            styles.stickyFooterWrap,
            {
              bottom: embedded
                ? Math.max(insets.bottom + 94, 102)
                : Math.max(insets.bottom + 14, 20),
            },
          ]}
        >
          <View style={styles.stickyFooterInner}>
            <GradientPillButton
              title="Start Day Workout"
              onPress={handleStartDayWorkout}
            />
          </View>
        </View>
      ) : null}

      <Modal
        visible={builderOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setBuilderOpen(false)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={styles.modalOverlay}
        >
          <NeuCard variant="navy" style={[styles.modalCard, NAVY_SHADOW]}>
            <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 12 }}>
              <View style={styles.modalHeader}>
                <Text style={styles.modalTitle}>
                  {editingSplitId ? 'Edit Custom Split' : 'Build Custom Split'}
                </Text>
                <NeuCircleButton
                  variant="navy"
                  onPress={() => setBuilderOpen(false)}
                  accessibilityLabel="Close builder"
                  icon={<Ionicons name="close" size={18} color={COLORS.textOnNavy} />}
                />
              </View>

              {builderError ? <Text style={styles.errorText}>{builderError}</Text> : null}

              <NeuInput
                variant="navy"
                value={splitName}
                onChangeText={setSplitName}
                placeholder="Split name (e.g., 4-Day Upper/Lower)"
              />

              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
                {WEEK_DAYS.map((d) => {
                  const active = builderDay === d;
                  return (
                    <Pressable
                      key={d}
                      onPress={() => setBuilderDay(d)}
                      accessibilityRole="button"
                      accessibilityState={{ selected: active }}
                      accessibilityLabel={`Edit ${d}`}
                      style={[styles.builderDayBtn, active && styles.builderDayBtnActive]}
                    >
                      <Text style={styles.builderDayText}>
                        {d} ({customDays[d].isRestDay ? 'Rest' : customDays[d].exercises.length})
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>

              <Pressable
                onPress={() => toggleRestDayInBuilder(builderDay)}
                accessibilityRole="button"
                accessibilityLabel={`Toggle ${builderDay} rest day`}
                style={styles.restToggleBtn}
              >
                <Text style={styles.restToggleText}>
                  {customDays[builderDay].isRestDay
                    ? `${builderDay}: Rest Day (Tap to Add Exercises)`
                    : `${builderDay}: Training Day (Tap to Mark Rest)`}
                </Text>
              </Pressable>

              {!customDays[builderDay].isRestDay ? (
                <>
                  {customDays[builderDay].exercises.map((item, idx) => (
                    <View key={item.exerciseId} style={styles.builderExRow}>
                      <Text style={styles.builderExName}>{item.exerciseName}</Text>
                      <View style={styles.builderSteppers}>
                        <Pressable
                          onPress={() => updateBuilderExField(idx, 'sets', -1)}
                          accessibilityRole="button"
                          accessibilityLabel={`Decrease sets for ${item.exerciseName}`}
                          style={styles.miniBtn}
                        >
                          <Text style={styles.miniBtnText}>S-</Text>
                        </Pressable>
                        <Text style={styles.miniVal}>{item.sets}s</Text>
                        <Pressable
                          onPress={() => updateBuilderExField(idx, 'sets', 1)}
                          accessibilityRole="button"
                          accessibilityLabel={`Increase sets for ${item.exerciseName}`}
                          style={styles.miniBtn}
                        >
                          <Text style={styles.miniBtnText}>S+</Text>
                        </Pressable>
                        <Pressable
                          onPress={() => updateBuilderExField(idx, 'weight', -2.5)}
                          accessibilityRole="button"
                          accessibilityLabel={`Decrease weight for ${item.exerciseName}`}
                          style={styles.miniBtn}
                        >
                          <Text style={styles.miniBtnText}>-</Text>
                        </Pressable>
                        <Text style={styles.miniVal}>{item.weight}kg</Text>
                        <Pressable
                          onPress={() => updateBuilderExField(idx, 'weight', 2.5)}
                          accessibilityRole="button"
                          accessibilityLabel={`Increase weight for ${item.exerciseName}`}
                          style={styles.miniBtn}
                        >
                          <Text style={styles.miniBtnText}>+</Text>
                        </Pressable>
                      </View>
                    </View>
                  ))}

                  <NeuInput
                    variant="navy"
                    value={exSearch}
                    onChangeText={setExSearch}
                    placeholder="Filter 42+ exercises to add..."
                  />

                  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
                    {filteredCatalog.map((ex) => (
                      <Pressable
                        key={ex.id}
                        onPress={() => addExerciseToBuilderDay(ex)}
                        accessibilityRole="button"
                        accessibilityLabel={`Add ${ex.name} to ${builderDay}`}
                        style={styles.catalogChip}
                      >
                        <Text style={styles.catalogChipText}>+ {ex.name}</Text>
                      </Pressable>
                    ))}
                  </ScrollView>
                </>
              ) : null}

              <GradientPillButton
                title={editingSplitId ? 'Update Custom Split' : 'Save Custom Split'}
                onPress={handleSaveCustomSplit}
                loading={savingSplit}
              />
            </ScrollView>
          </NeuCard>
        </KeyboardAvoidingView>
      </Modal>

      <ExerciseFormModal
        visible={Boolean(demoExercise)}
        exercise={demoExercise}
        onClose={() => setDemoExercise(null)}
      />
    </Wrapper>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.canvas,
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 180,
    gap: 14,
    width: '100%',
    maxWidth: 1440,
    alignSelf: 'center',
  },
  stickyFooterWrap: {
    position: 'absolute',
    left: 16,
    right: 16,
    alignItems: 'center',
  },
  stickyFooterInner: {
    width: '100%',
    maxWidth: 1440,
  },
  splitBtnRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  screenTitle: {
    fontSize: 20,
    fontWeight: '800',
    color: COLORS.textPrimary,
  },
  splitTopActions: {
    gap: 10,
  },
  splitPills: {
    gap: 8,
  },
  pillBase: {
    borderRadius: RADII.pill,
    overflow: 'hidden',
    minWidth: 48,
    minHeight: 48,
    justifyContent: 'center',
  },
  pillInactive: {
    backgroundColor: COLORS.surface,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  pillGrad: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    minHeight: 48,
    justifyContent: 'center',
  },
  pillText: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  pillTextActive: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.textOnNavy,
  },
  daysRow: {
    flexDirection: 'row',
    gap: 8,
    paddingVertical: 2,
  },
  dayChip: {
    minWidth: 54,
    minHeight: 54,
    borderRadius: RADII.md,
    overflow: 'hidden',
  },
  dayChipInactive: {
    backgroundColor: COLORS.surface,
  },
  dayChipGrad: {
    minWidth: 54,
    minHeight: 54,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 8,
    paddingHorizontal: 10,
  },
  dayChipInner: {
    minWidth: 54,
    minHeight: 54,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 8,
    paddingHorizontal: 10,
  },
  dayText: {
    fontSize: 12,
    fontWeight: '800',
    color: COLORS.textPrimary,
  },
  dayTextActive: {
    fontSize: 12,
    fontWeight: '800',
    color: COLORS.textOnNavy,
  },
  daySub: {
    fontSize: 10,
    color: COLORS.textMuted,
    marginTop: 2,
  },
  daySubActive: {
    fontSize: 10,
    color: 'rgba(248,250,252,0.9)',
    marginTop: 2,
  },
  dayHeaderCard: {
    gap: 12,
  },
  dayHeaderTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  navyEyebrow: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.amber,
  },
  dayFocusTitle: {
    fontSize: 20,
    fontWeight: '800',
    color: COLORS.textOnNavy,
    marginTop: 2,
  },
  countBadge: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.textOnNavy,
    backgroundColor: COLORS.navySecondary,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADII.pill,
    overflow: 'hidden',
    ...TABULAR_NUMS,
  },
  dashedDivider: {
    borderBottomWidth: 1,
    borderStyle: 'dashed',
    borderColor: COLORS.navyDashed,
  },
  restCopy: {
    fontSize: 13,
    color: COLORS.textMutedOnNavy,
    lineHeight: 20,
  },
  exRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 48,
    paddingVertical: 6,
  },
  demoPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: COLORS.navySecondary,
    borderRadius: RADII.pill,
    paddingHorizontal: 10,
    paddingVertical: 6,
    minHeight: 36,
  },
  demoPillText: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.amber,
  },
  exName: {
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.textOnNavy,
  },
  exMeta: {
    fontSize: 12,
    color: COLORS.textMutedOnNavy,
    ...TABULAR_NUMS,
  },
  exOverload: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.coral,
    ...TABULAR_NUMS,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(21, 24, 40, 0.65)',
    justifyContent: 'center',
    padding: 16,
  },
  modalCard: {
    maxHeight: '88%',
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: COLORS.textOnNavy,
  },
  errorText: {
    color: COLORS.danger,
    fontSize: 13,
    fontWeight: '600',
  },
  builderDayBtn: {
    backgroundColor: COLORS.navySecondary,
    borderRadius: RADII.pill,
    minWidth: 48,
    minHeight: 48,
    paddingHorizontal: 12,
    paddingVertical: 10,
    justifyContent: 'center',
    alignItems: 'center',
  },
  builderDayBtnActive: {
    backgroundColor: COLORS.coral,
  },
  builderDayText: {
    color: COLORS.textOnNavy,
    fontSize: 12,
    fontWeight: '700',
  },
  restToggleBtn: {
    backgroundColor: COLORS.navySecondary,
    borderRadius: RADII.md,
    minHeight: 48,
    padding: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  restToggleText: {
    color: COLORS.amber,
    fontSize: 12,
    fontWeight: '700',
  },
  builderExRow: {
    backgroundColor: COLORS.navySecondary,
    borderRadius: RADII.sm,
    padding: 10,
    gap: 6,
  },
  builderExName: {
    color: COLORS.textOnNavy,
    fontSize: 13,
    fontWeight: '700',
  },
  builderSteppers: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  miniBtn: {
    backgroundColor: COLORS.navy,
    borderRadius: 8,
    minWidth: 48,
    minHeight: 48,
    paddingHorizontal: 8,
    paddingVertical: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  miniBtnText: {
    color: COLORS.amber,
    fontSize: 11,
    fontWeight: '800',
  },
  miniVal: {
    color: COLORS.textOnNavy,
    fontSize: 12,
    fontWeight: '700',
    ...TABULAR_NUMS,
  },
  catalogChip: {
    backgroundColor: COLORS.navySecondary,
    borderRadius: RADII.pill,
    minWidth: 48,
    minHeight: 48,
    paddingHorizontal: 14,
    paddingVertical: 10,
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: COLORS.navyDashed,
  },
  catalogChipText: {
    color: COLORS.textOnNavy,
    fontSize: 12,
    fontWeight: '700',
  },
});
