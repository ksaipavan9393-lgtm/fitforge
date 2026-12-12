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
import Svg, { Polyline, Circle as SvgCircle } from 'react-native-svg';
import { apiFetch } from '../config/api';
import { fetchExercisesCatalog, OFFLINE_EXERCISES } from '../utils/catalogCache';
import { getLocalDateKey } from '../utils/dateUtils';
import {
  FloatingCard,
  GradientPillButton,
  HeroFloatingCard,
  InsetRow,
  NeuCard,
  NeuCircleButton,
  NeuInput,
} from '../components/TactileUI';
import { ProgressSkeleton } from '../components/SkeletonLoader';
import {
  VolumeBarChart,
  WeightProgressionLineChart,
} from '../components/ProgressCharts';
import { COLORS, NAVY_SHADOW, NEU_SHADOW_SM, RADII, SCREEN_PAD, TABULAR_NUMS } from '../theme/tokens';

const HYBRID_DEFAULT_LIFTS = [
  { name: 'Chest-Supported V-Grip T-Bar Row', muscleGroup: 'Back' },
  { name: 'Incline Dumbbell Press', muscleGroup: 'Chest' },
  { name: 'Lat Pulldown', muscleGroup: 'Back' },
  { name: 'Bayesian Curl', muscleGroup: 'Biceps' },
  { name: 'Machine Squat', muscleGroup: 'Legs' },
];

const EMPTY_WEEKLY_POINTS = ['W1', 'W2', 'W3', 'W4', 'W5', 'W6'].map((w) => ({
  weekLabel: w,
  topWeightKg: 0,
  repsAtTopWeight: 0,
  estimated1RM: 0,
  exerciseVolumeKg: 0,
  weightDeltaKg: 0,
  totalSets: 0,
}));

export default function ProgressScreen({ navigation, embedded = false }) {
  const insets = useSafeAreaInsets();
  const queryClient = useQueryClient();
  const [volumeMetric, setVolumeMetric] = useState('tonnage');
  const [lineMetric, setLineMetric] = useState('topWeight');
  const [selectedWeekIndex, setSelectedWeekIndex] = useState(5);
  const [selectedLiftName, setSelectedLiftName] = useState(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [liftExerciseId, setLiftExerciseId] = useState(null);
  const [weightInput, setWeightInput] = useState('60');
  const [repsInput, setRepsInput] = useState('10');
  const [setsInput, setSetsInput] = useState('3');
  const [savingBaseline, setSavingBaseline] = useState(false);
  const [formError, setFormError] = useState('');

  const [weighInOpen, setWeighInOpen] = useState(false);
  const [weighInInput, setWeighInInput] = useState('');
  const [savingWeighIn, setSavingWeighIn] = useState(false);
  const [weighInError, setWeighInError] = useState('');

  const { data: exercises = [] } = useQuery({
    queryKey: ['exercises'],
    queryFn: () => fetchExercisesCatalog(queryClient),
    initialData: OFFLINE_EXERCISES,
    initialDataUpdatedAt: 0,
  });

  const {
    data: progress,
    isLoading,
    isError,
    error,
    refetch,
  } = useQuery({
    queryKey: ['workoutProgress'],
    queryFn: () => apiFetch('/workouts/progress?weeks=6'),
    retry: false,
  });

  const { data: weightData } = useQuery({
    queryKey: ['measurements', 'weight'],
    queryFn: async () => {
      try {
        return await apiFetch('/measurements?type=weight&limit=30');
      } catch {
        return null;
      }
    },
  });

  const liftTabs = useMemo(() => {
    const logged = progress?.exerciseProgress || [];
    const byName = new Map();

    logged.forEach((item) => {
      byName.set(item.exerciseName.toLowerCase(), item);
    });

    HYBRID_DEFAULT_LIFTS.forEach((def) => {
      const key = def.name.toLowerCase();
      if (!byName.has(key)) {
        const matchedExercise = exercises.find(
          (e) => (e.name || '').toLowerCase() === key
        );
        byName.set(key, {
          exerciseId: matchedExercise?.id || null,
          exerciseName: def.name,
          muscleGroup: def.muscleGroup,
          currentTopWeightKg: 0,
          weightDeltaKg: 0,
          currentEstimated1RM: 0,
          nextSessionTarget: {
            weightKg: 20,
            reps: 8,
            recommendation: `Log a baseline set for ${def.name} to activate auto progressive overload targets.`,
          },
          personalRecords: {
            maxWeightKg: 0,
            best1RM: 0,
            bestSetVolumeKg: 0,
          },
          weeklyPoints: EMPTY_WEEKLY_POINTS,
        });
      }
    });

    return Array.from(byName.values());
  }, [progress, exercises]);

  const activeLift = useMemo(() => {
    if (liftTabs.length === 0) return null;
    if (selectedLiftName) {
      const match = liftTabs.find((l) => l.exerciseName === selectedLiftName);
      if (match) return match;
    }
    return liftTabs[0];
  }, [liftTabs, selectedLiftName]);

  const weeklyVolume = progress?.weeklyVolume || [];
  const activeWeekSummary =
    weeklyVolume[selectedWeekIndex] ||
    weeklyVolume[weeklyVolume.length - 1] || {
      weekLabel: 'W6',
      totalTonnageKg: progress?.currentWeekTonnageKg || 0,
      totalSets: progress?.currentWeekSets || 0,
      deltaPercent: progress?.tonnageChangePct || 0,
    };

  const handleOpenModal = (preferredExerciseId) => {
    setFormError('');
    const candidateId =
      preferredExerciseId ||
      activeLift?.exerciseId ||
      exercises[0]?.id ||
      null;
    setLiftExerciseId(candidateId);
    setModalOpen(true);
  };

  const handleSubmitBaseline = async () => {
    if (savingBaseline) return;
    setFormError('');
    const targetExerciseId = liftExerciseId || exercises[0]?.id;
    const weightKg = Number(weightInput);
    const reps = Number(repsInput);
    const setsCount = Number(setsInput) || 3;

    if (!targetExerciseId || Number.isNaN(weightKg) || weightKg < 0 || !reps || reps < 1) {
      setFormError('Enter a valid exercise, weight (kg), and reps.');
      return;
    }

    setSavingBaseline(true);
    try {
      const updated = await apiFetch('/workouts/progress/baseline', {
        method: 'POST',
        body: JSON.stringify({
          exerciseId: targetExerciseId,
          weightKg,
          reps,
          setsCount,
        }),
      });
      queryClient.setQueryData(['workoutProgress'], updated);
      const exObj = exercises.find((e) => e.id === targetExerciseId);
      if (exObj?.name) {
        setSelectedLiftName(exObj.name);
      }
      setModalOpen(false);
    } catch (err) {
      setFormError(
        err.status === 401
          ? 'Sign in on Profile to save weekly progression to SQLite.'
          : err.message || 'Could not log weekly lift.'
      );
    } finally {
      setSavingBaseline(false);
    }
  };

  const handleSaveWeighIn = async () => {
    if (savingWeighIn) return;
    setWeighInError('');
    const parsedWeight = Number(weighInInput);
    if (Number.isNaN(parsedWeight) || parsedWeight < 20 || parsedWeight > 350) {
      setWeighInError('Enter a valid body weight in kg (20 - 350).');
      return;
    }

    setSavingWeighIn(true);
    try {
      await apiFetch('/measurements', {
        method: 'POST',
        body: JSON.stringify({
          type: 'weight',
          value: parsedWeight,
          unit: 'kg',
          date: getLocalDateKey(),
        }),
      });
      await queryClient.invalidateQueries({ queryKey: ['measurements', 'weight'] });
      setWeighInOpen(false);
      setWeighInInput('');
    } catch (err) {
      setWeighInError(
        err.status === 401
          ? 'Sign in on Profile to save body weight check-ins.'
          : err.message || 'Could not save weigh-in.'
      );
    } finally {
      setSavingWeighIn(false);
    }
  };

  const weightEntries = weightData?.entries || [];
  const weightChartPoints = useMemo(() => {
    if (weightEntries.length === 0) return '';
    const vals = weightEntries.map((e) => e.value);
    const min = Math.min(...vals);
    const max = Math.max(...vals);
    const span = Math.max(0.5, max - min);
    const w = 260;
    const h = 64;
    if (vals.length === 1) return `12,${h / 2} ${w - 12},${h / 2}`;
    return vals
      .map((v, idx) => {
        const x = 12 + (idx / (vals.length - 1)) * (w - 24);
        const y = h - 10 - ((v - min) / span) * (h - 20);
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' ');
  }, [weightEntries]);

  const deltaPct = activeWeekSummary?.deltaPercent ?? 0;
  const deltaPrefix = deltaPct >= 0 ? '+' : '';
  const Wrapper = embedded ? View : SafeAreaView;

  return (
    <Wrapper style={styles.container}>
      <ScrollView
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: Math.max(insets.bottom + 156, 168) },
        ]}
        showsVerticalScrollIndicator={false}
      >
        {!embedded ? (
          <View style={styles.topRow}>
            <NeuCircleButton
              onPress={() => navigation.goBack()}
              accessibilityLabel="Back"
              icon={<Ionicons name="chevron-back" size={20} color={COLORS.textPrimary} />}
            />
            <Text style={styles.screenTitle}>Volume &amp; Overload</Text>
            <NeuCircleButton
              variant="gradient"
              label="+"
              onPress={() => handleOpenModal()}
              accessibilityLabel="Log Lift"
            />
          </View>
        ) : (
          <View style={styles.embeddedActions}>
            <Pressable
              onPress={() => {
                setWeighInError('');
                setWeighInInput(
                  weightData?.latestWeightKg ? String(weightData.latestWeightKg) : ''
                );
                setWeighInOpen(true);
              }}
              accessibilityRole="button"
              accessibilityLabel="Log body weight weigh-in"
              style={styles.embeddedChip}
            >
              <Ionicons name="scale-outline" size={15} color={COLORS.coral} />
              <Text style={styles.embeddedChipText}>+ Log Weigh-In</Text>
            </Pressable>
            <Pressable
              onPress={() => handleOpenModal()}
              accessibilityRole="button"
              accessibilityLabel="Log baseline lift"
              style={styles.embeddedChip}
            >
              <Ionicons name="add-circle-outline" size={15} color={COLORS.coral} />
              <Text style={styles.embeddedChipText}>+ Log Baseline Lift</Text>
            </Pressable>
          </View>
        )}

        <NeuCard variant="navy" style={styles.cardGap}>
          <View style={styles.heroTop}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={styles.navyEyebrow}>
                Weekly Volume ({activeWeekSummary.weekLabel || 'W6'})
              </Text>
              <Text style={styles.heroValue}>
                {Math.round(activeWeekSummary.totalTonnageKg || 0)} kg
              </Text>
              <Text style={styles.heroSub}>
                {activeWeekSummary.totalSets || 0} working sets
              </Text>
            </View>
            <LinearGradient colors={COLORS.gradient} style={styles.deltaBadge}>
              <Text style={styles.deltaText}>
                {deltaPrefix}
                {deltaPct}% WoW
              </Text>
            </LinearGradient>
          </View>

          <View style={styles.dashedDivider} />

          <VolumeBarChart
            weeklyVolume={weeklyVolume}
            metric={volumeMetric}
            onMetricChange={setVolumeMetric}
            selectedWeekIndex={selectedWeekIndex}
            onSelectWeek={setSelectedWeekIndex}
          />
        </NeuCard>

        {isLoading ? (
          <ProgressSkeleton />
        ) : isError ? (
          <NeuCard style={styles.stateCard}>
            <Text style={styles.errorText}>
              {error?.status === 401
                ? 'Sign in to sync your personal progression charts.'
                : String(error?.message || '').includes('Exception') ||
                    String(error?.message || '').includes('Network request failed')
                  ? 'Offline · Connect to sync progression charts.'
                  : error?.message || 'Could not load weekly progress.'}
            </Text>
            <GradientPillButton title="Retry" onPress={refetch} />
          </NeuCard>
        ) : null}

        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Lift Selector</Text>
          <Pressable
            onPress={() => handleOpenModal(activeLift?.exerciseId)}
            accessibilityRole="button"
            accessibilityLabel="Log lift baseline"
            style={styles.logInlineBtn}
          >
            <Text style={styles.logInlineText}>+ Log Lift</Text>
          </Pressable>
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.liftPills}
        >
          {liftTabs.map((lift) => {
            const active = lift.exerciseName === activeLift?.exerciseName;
            return (
              <Pressable
                key={lift.exerciseName}
                onPress={() => setSelectedLiftName(lift.exerciseName)}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                accessibilityLabel={`Select ${lift.exerciseName}`}
                style={[
                  styles.liftPill,
                  !active && styles.liftPillInactive,
                  !active && NEU_SHADOW_SM,
                ]}
              >
                {active ? (
                  <LinearGradient
                    colors={COLORS.gradient}
                    start={{ x: 0, y: 0.5 }}
                    end={{ x: 1, y: 0.5 }}
                    style={styles.liftPillGradient}
                  >
                    <Text style={styles.liftPillTextActive}>{lift.exerciseName}</Text>
                  </LinearGradient>
                ) : (
                  <Text style={styles.liftPillText}>{lift.exerciseName}</Text>
                )}
              </Pressable>
            );
          })}
        </ScrollView>

        {activeLift ? (
          <>
            <WeightProgressionLineChart
              weeklyPoints={activeLift.weeklyPoints}
              exerciseName={`${activeLift.exerciseName} · ${activeLift.muscleGroup}`}
              metric={lineMetric}
              onMetricChange={setLineMetric}
            />

            <NeuCard style={styles.overloadBanner}>
              <View style={styles.bannerHeader}>
                <Ionicons name="flash" size={18} color={COLORS.coral} />
                <Text style={styles.bannerTitle}>
                  Auto Progressive Overload Next-Session Target
                </Text>
              </View>
              <Text style={styles.bannerTarget}>
                Next session: {activeLift.nextSessionTarget?.weightKg ?? 20} kg ×{' '}
                {activeLift.nextSessionTarget?.reps ?? 8} reps
              </Text>
              <Text style={styles.bannerCopy}>
                {activeLift.nextSessionTarget?.recommendation}
              </Text>

              <View style={styles.liftPrRow}>
                <View style={styles.liftPrItem}>
                  <Text style={styles.liftPrVal}>
                    {activeLift.personalRecords?.maxWeightKg || 0} kg
                  </Text>
                  <Text style={styles.liftPrLabel}>Max Weight</Text>
                </View>
                <View style={styles.liftPrItem}>
                  <Text style={[styles.liftPrVal, { color: COLORS.coral }]}>
                    {activeLift.personalRecords?.best1RM || 0} kg
                  </Text>
                  <Text style={styles.liftPrLabel}>Best Est. 1RM</Text>
                </View>
                <View style={styles.liftPrItem}>
                  <Text style={styles.liftPrVal}>
                    {activeLift.personalRecords?.bestSetVolumeKg || 0} kg
                  </Text>
                  <Text style={styles.liftPrLabel}>Best Set Vol</Text>
                </View>
              </View>
            </NeuCard>
          </>
        ) : null}

        <FloatingCard style={styles.weightCard}>
          <View style={styles.weightHeader}>
            <View style={{ flex: 1 }}>
              <Text style={styles.sectionTitle}>Body Weight Trend</Text>
              <Text style={styles.weightSub}>
                {weightData?.latestWeightKg ? `${weightData.latestWeightKg} kg` : 'No weigh-in yet'}
                {weightData?.targetWeightKg ? ` → Goal ${weightData.targetWeightKg} kg` : ''}
              </Text>
            </View>
            <Pressable
              onPress={() => {
                setWeighInError('');
                setWeighInInput(
                  weightData?.latestWeightKg ? String(weightData.latestWeightKg) : ''
                );
                setWeighInOpen(true);
              }}
              accessibilityRole="button"
              accessibilityLabel="Log weigh-in"
              style={styles.logInlineBtn}
            >
              <Text style={styles.logInlineText}>+ Weigh-In</Text>
            </Pressable>
          </View>

          {weightEntries.length > 0 ? (
            <View style={styles.sparkWrap}>
              <Svg width="100%" height={70} viewBox="0 0 260 64">
                <Polyline
                  fill="none"
                  stroke={COLORS.coral}
                  strokeWidth={3}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  points={weightChartPoints}
                />
                {weightEntries.slice(-1).map((_, idx) => {
                  const pts = weightChartPoints.split(' ');
                  const lastPt = (pts[pts.length - 1] || '130,32').split(',');
                  return (
                    <SvgCircle
                      key={idx}
                      cx={Number(lastPt[0]) || 130}
                      cy={Number(lastPt[1]) || 32}
                      r={4.5}
                      fill={COLORS.amber}
                    />
                  );
                })}
              </Svg>
            </View>
          ) : (
            <Text style={styles.emptyWeightCopy}>
              Tap + Weigh-In to plot your morning fasted body weight trend.
            </Text>
          )}

          {weightEntries.slice(-3).reverse().map((wItem) => (
            <InsetRow key={wItem.id} style={styles.weighRow}>
              <Text style={styles.weighDate}>{wItem.date}</Text>
              <Text style={styles.weighVal}>{wItem.value} {wItem.unit}</Text>
            </InsetRow>
          ))}
        </FloatingCard>

        <NeuCard style={styles.muscleCard}>
          <Text style={styles.sectionTitle}>
            Muscle-Group Weekly Set Gauges (10–20 sets)
          </Text>
          {(progress?.muscleGroupSets || [
            'Chest',
            'Back',
            'Shoulders',
            'Biceps',
            'Triceps',
            'Legs',
            'Core',
          ].map((m) => ({
            muscleGroup: m,
            workingSets: 0,
            targetMin: 10,
            targetMax: 20,
          }))).map((mg) => {
            const pct = Math.min(100, Math.round((mg.workingSets / (mg.targetMax || 20)) * 100));
            return (
              <View key={mg.muscleGroup} style={styles.muscleRow}>
                <View style={styles.muscleTop}>
                  <Text style={styles.muscleName}>{mg.muscleGroup}</Text>
                  <Text style={styles.muscleSets}>
                    {mg.workingSets} / {mg.targetMin}-{mg.targetMax} sets
                  </Text>
                </View>
                <View style={styles.muscleTrack}>
                  <LinearGradient
                    colors={COLORS.gradient}
                    start={{ x: 0, y: 0.5 }}
                    end={{ x: 1, y: 0.5 }}
                    style={[
                      styles.muscleFill,
                      { width: `${mg.workingSets > 0 ? Math.max(6, pct) : 0}%` },
                    ]}
                  />
                </View>
              </View>
            );
          })}
        </NeuCard>
      </ScrollView>

      <Modal
        visible={modalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setModalOpen(false)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={styles.modalOverlay}
        >
          <NeuCard variant="navy" style={[styles.modalCard, NAVY_SHADOW]}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Log Lift Baseline</Text>
              <NeuCircleButton
                variant="navy"
                onPress={() => setModalOpen(false)}
                accessibilityLabel="Close modal"
                icon={<Ionicons name="close" size={18} color={COLORS.textOnNavy} />}
              />
            </View>

            {formError ? <Text style={styles.errorText}>{formError}</Text> : null}

            <Text style={styles.modalLabel}>Exercise</Text>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.modalExRow}
            >
              {exercises.map((ex) => {
                const active = (liftExerciseId || exercises[0]?.id) === ex.id;
                return (
                  <Pressable
                    key={ex.id}
                    onPress={() => setLiftExerciseId(ex.id)}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                    accessibilityLabel={`Select ${ex.name}`}
                    style={[
                      styles.modalExChip,
                      active && styles.modalExChipActive,
                    ]}
                  >
                    <Text style={styles.modalExText}>{ex.name}</Text>
                  </Pressable>
                );
              })}
            </ScrollView>

            <View style={styles.modalInputs}>
              <View style={{ flex: 1 }}>
                <Text style={styles.modalLabel}>Weight (kg)</Text>
                <NeuInput
                  variant="navy"
                  value={weightInput}
                  onChangeText={setWeightInput}
                  keyboardType="numeric"
                />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.modalLabel}>Reps</Text>
                <NeuInput
                  variant="navy"
                  value={repsInput}
                  onChangeText={setRepsInput}
                  keyboardType="numeric"
                />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.modalLabel}>Sets</Text>
                <NeuInput
                  variant="navy"
                  value={setsInput}
                  onChangeText={setSetsInput}
                  keyboardType="numeric"
                />
              </View>
            </View>

            <GradientPillButton
              title="Save Weekly Baseline"
              onPress={handleSubmitBaseline}
              loading={savingBaseline}
            />
          </NeuCard>
        </KeyboardAvoidingView>
      </Modal>
      <Modal
        visible={weighInOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setWeighInOpen(false)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={styles.modalOverlay}
        >
          <HeroFloatingCard style={[styles.modalCard, NAVY_SHADOW]}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Log Body Weight</Text>
              <NeuCircleButton
                variant="navy"
                onPress={() => setWeighInOpen(false)}
                accessibilityLabel="Close weigh-in modal"
                icon={<Ionicons name="close" size={18} color={COLORS.textOnNavy} />}
              />
            </View>
            {weighInError ? <Text style={styles.errorText}>{weighInError}</Text> : null}
            <Text style={styles.modalLabel}>Weight (kg)</Text>
            <NeuInput
              variant="navy"
              value={weighInInput}
              onChangeText={setWeighInInput}
              keyboardType="numeric"
              placeholder="e.g. 84.5"
            />
            <GradientPillButton
              title="Save Weigh-In"
              onPress={handleSaveWeighIn}
              loading={savingWeighIn}
              style={{ marginTop: 8 }}
            />
          </HeroFloatingCard>
        </KeyboardAvoidingView>
      </Modal>
    </Wrapper>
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
    gap: 14,
    width: '100%',
    maxWidth: 1440,
    alignSelf: 'center',
  },
  embeddedActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  embeddedChip: {
    flex: 1,
    minWidth: 140,
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: COLORS.surface,
    borderRadius: RADII.pill,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: 'rgba(15, 23, 42, 0.05)',
  },
  embeddedChipText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.textPrimary,
    flexShrink: 1,
    textAlign: 'center',
  },
  weightCard: {
    gap: 10,
  },
  weightHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  weightSub: {
    fontSize: 12,
    color: COLORS.coral,
    fontWeight: '700',
    marginTop: 2,
    ...TABULAR_NUMS,
  },
  sparkWrap: {
    backgroundColor: COLORS.inset,
    borderRadius: RADII.sm,
    padding: 8,
  },
  emptyWeightCopy: {
    fontSize: 12,
    color: COLORS.textMuted,
  },
  weighRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  weighDate: {
    fontSize: 12,
    color: COLORS.textMuted,
    fontWeight: '600',
  },
  weighVal: {
    fontSize: 13,
    fontWeight: '800',
    color: COLORS.textPrimary,
    ...TABULAR_NUMS,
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
  cardGap: {
    gap: 14,
  },
  heroTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 10,
  },
  navyEyebrow: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.amber,
  },
  heroValue: {
    fontSize: 32,
    fontWeight: '800',
    color: COLORS.textOnNavy,
    marginTop: 2,
    ...TABULAR_NUMS,
  },
  heroSub: {
    fontSize: 12,
    color: COLORS.textMutedOnNavy,
    ...TABULAR_NUMS,
  },
  deltaBadge: {
    borderRadius: RADII.pill,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  deltaText: {
    color: COLORS.textOnNavy,
    fontSize: 12,
    fontWeight: '800',
    ...TABULAR_NUMS,
  },
  dashedDivider: {
    borderBottomWidth: 1,
    borderStyle: 'dashed',
    borderColor: COLORS.navyDashed,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 4,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: COLORS.textPrimary,
  },
  logInlineBtn: {
    minWidth: 48,
    minHeight: 48,
    paddingHorizontal: 12,
    justifyContent: 'center',
  },
  logInlineText: {
    fontSize: 13,
    fontWeight: '800',
    color: COLORS.coral,
  },
  liftPills: {
    gap: 8,
    paddingVertical: 2,
  },
  liftPill: {
    borderRadius: RADII.pill,
    overflow: 'hidden',
    minWidth: 48,
    minHeight: 48,
    justifyContent: 'center',
  },
  liftPillInactive: {
    backgroundColor: COLORS.surface,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  liftPillGradient: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    minHeight: 48,
    justifyContent: 'center',
  },
  liftPillText: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  liftPillTextActive: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.textOnNavy,
  },
  overloadBanner: {
    gap: 8,
  },
  bannerHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  bannerTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: COLORS.coral,
  },
  bannerTarget: {
    fontSize: 18,
    fontWeight: '800',
    color: COLORS.textPrimary,
    ...TABULAR_NUMS,
  },
  bannerCopy: {
    fontSize: 13,
    color: COLORS.textMuted,
    lineHeight: 19,
  },
  liftPrRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    backgroundColor: COLORS.recessed,
    borderRadius: RADII.md,
    padding: 12,
    marginTop: 4,
  },
  liftPrItem: {
    flex: 1,
    minWidth: 0,
    alignItems: 'center',
    paddingHorizontal: 4,
  },
  liftPrVal: {
    fontSize: 15,
    fontWeight: '800',
    color: COLORS.textPrimary,
    textAlign: 'center',
    ...TABULAR_NUMS,
  },
  liftPrLabel: {
    fontSize: 11,
    color: COLORS.textMuted,
    marginTop: 2,
    textAlign: 'center',
  },
  muscleCard: {
    gap: 12,
  },
  muscleRow: {
    gap: 6,
  },
  muscleTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  muscleName: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  muscleSets: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.textMuted,
    ...TABULAR_NUMS,
  },
  muscleTrack: {
    height: 9,
    borderRadius: 5,
    backgroundColor: COLORS.recessed,
    overflow: 'hidden',
  },
  muscleFill: {
    height: '100%',
    borderRadius: 5,
  },
  stateCard: {
    alignItems: 'center',
    gap: 10,
  },
  stateText: {
    fontSize: 14,
    color: COLORS.textMuted,
    textAlign: 'center',
  },
  errorText: {
    fontSize: 13,
    color: COLORS.danger,
    textAlign: 'center',
    fontWeight: '600',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(21, 24, 40, 0.6)',
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: {
    gap: 14,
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
  modalLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.textMutedOnNavy,
    marginBottom: 4,
  },
  modalExRow: {
    gap: 8,
  },
  modalExChip: {
    backgroundColor: COLORS.navySecondary,
    borderRadius: RADII.pill,
    minWidth: 48,
    minHeight: 48,
    justifyContent: 'center',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: COLORS.navyDashed,
  },
  modalExChipActive: {
    borderColor: COLORS.coral,
    backgroundColor: COLORS.coral,
  },
  modalExText: {
    color: COLORS.textOnNavy,
    fontSize: 12,
    fontWeight: '700',
  },
  modalInputs: {
    flexDirection: 'row',
    gap: 10,
  },
});
