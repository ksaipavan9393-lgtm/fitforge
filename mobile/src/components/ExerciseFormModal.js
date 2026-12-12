import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import Svg, { Circle, Line, Rect } from 'react-native-svg';
import {
  FloatingCard,
  GradientPillButton,
  NeuCircleButton,
} from './TactileUI';
import { COLORS, FLOATING_BORDER, RADII, SCREEN_PAD } from '../theme/tokens';

function BiomechanicalFallback({ demoType = 'press', category = 'chest' }) {
  const anim = useRef(new Animated.Value(0)).current;
  const [phase, setPhase] = useState(0);

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(anim, {
          toValue: 1,
          duration: 900,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: false,
        }),
        Animated.timing(anim, {
          toValue: 0,
          duration: 900,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: false,
        }),
      ])
    );
    loop.start();
    const id = anim.addListener(({ value }) => setPhase(value));
    return () => {
      anim.removeListener(id);
      loop.stop();
    };
  }, [anim]);

  const type = String(demoType || category || 'press').toLowerCase();
  const isSquat = type === 'squat' || type === 'lunge' || type === 'legs';
  const isPull = type === 'pullup' || type === 'pulldown' || type === 'row' || type === 'back';
  const isCurl = type === 'curl' || type === 'biceps';
  const isPlank = type === 'plank' || type === 'abs';

  // Interpolate joint positions for a clear looping stick-figure motion
  const barY = isSquat
    ? 62 + phase * 34
    : isPull
      ? 36 + phase * 36
      : 82 - phase * 34;
  const hipY = isSquat ? 104 + phase * 28 : 104;
  const kneeX = isSquat ? 104 + phase * 18 : 100;
  const elbowX = isCurl ? 116 : isPull ? 78 + phase * 12 : 76;
  const elbowY = isCurl ? 90 : isPull ? 62 + phase * 18 : 88 - phase * 18;
  const handX = isCurl ? 118 + phase * 8 : isPull ? 80 : 76;
  const handY = isCurl ? 106 - phase * 34 : barY;

  return (
    <View style={styles.fallbackBox}>
      <Svg width="200" height="164" viewBox="0 0 200 164">
        {/* Ground / bench base */}
        <Line x1="24" y1="146" x2="176" y2="146" stroke="#CBD5E1" strokeWidth="4" strokeLinecap="round" />
        {isPlank ? (
          <>
            <Circle cx="52" cy={96 - phase * 4} r="10" fill={COLORS.navy} />
            <Line x1="60" y1={102 - phase * 4} x2="146" y2={116 - phase * 6} stroke={COLORS.navy} strokeWidth="7" strokeLinecap="round" />
            <Line x1="64" y1={104 - phase * 4} x2="58" y2="142" stroke={COLORS.coral} strokeWidth="6" strokeLinecap="round" />
            <Line x1="146" y1={116 - phase * 6} x2="154" y2="142" stroke={COLORS.navy} strokeWidth="6" strokeLinecap="round" />
          </>
        ) : (
          <>
            {/* Barbell / Cable resistance cue */}
            {isPull ? (
              <Line x1="62" y1="24" x2="138" y2="24" stroke="#94A3B8" strokeWidth="4" strokeLinecap="round" />
            ) : null}
            <Line
              x1={isCurl ? handX - 10 : 54}
              y1={handY}
              x2={isCurl ? handX + 10 : 146}
              y2={handY}
              stroke={COLORS.coral}
              strokeWidth="5"
              strokeLinecap="round"
            />
            {!isCurl ? (
              <>
                <Rect x="48" y={handY - 8} width="8" height="16" rx="2" fill={COLORS.navy} />
                <Rect x="144" y={handY - 8} width="8" height="16" rx="2" fill={COLORS.navy} />
              </>
            ) : (
              <Circle cx={handX} cy={handY} r="7" fill={COLORS.navy} />
            )}

            {/* Head */}
            <Circle cx="100" cy={isSquat ? 46 + phase * 22 : 44} r="11" fill={COLORS.navy} />
            {/* Torso */}
            <Line
              x1="100"
              y1={isSquat ? 58 + phase * 22 : 56}
              x2="100"
              y2={hipY}
              stroke={COLORS.navy}
              strokeWidth="8"
              strokeLinecap="round"
            />
            {/* Arms */}
            <Line
              x1="100"
              y1={isSquat ? 64 + phase * 22 : 64}
              x2={elbowX}
              y2={elbowY}
              stroke={COLORS.coral}
              strokeWidth="6"
              strokeLinecap="round"
            />
            <Line
              x1={elbowX}
              y1={elbowY}
              x2={handX}
              y2={handY}
              stroke={COLORS.coral}
              strokeWidth="6"
              strokeLinecap="round"
            />
            {!isCurl ? (
              <>
                <Line
                  x1="100"
                  y1={isSquat ? 64 + phase * 22 : 64}
                  x2={200 - elbowX}
                  y2={elbowY}
                  stroke={COLORS.coral}
                  strokeWidth="6"
                  strokeLinecap="round"
                />
                <Line
                  x1={200 - elbowX}
                  y1={elbowY}
                  x2={200 - handX}
                  y2={handY}
                  stroke={COLORS.coral}
                  strokeWidth="6"
                  strokeLinecap="round"
                />
              </>
            ) : null}
            {/* Legs */}
            <Line x1="100" y1={hipY} x2={kneeX} y2="126" stroke={COLORS.navy} strokeWidth="7" strokeLinecap="round" />
            <Line x1={kneeX} y1="126" x2="90" y2="144" stroke={COLORS.navy} strokeWidth="6" strokeLinecap="round" />
            <Line x1="100" y1={hipY} x2={200 - kneeX} y2="126" stroke={COLORS.navy} strokeWidth="7" strokeLinecap="round" />
            <Line x1={200 - kneeX} y1="126" x2="110" y2="144" stroke={COLORS.navy} strokeWidth="6" strokeLinecap="round" />
          </>
        )}
      </Svg>
      <View style={styles.offlineMediaBadge}>
        <Ionicons name="fitness-outline" size={13} color={COLORS.coral} />
        <Text style={styles.offlineMediaText}>Biomechanical Form Guide</Text>
      </View>
    </View>
  );
}

export default function ExerciseFormModal({
  visible,
  exercise,
  onClose,
  onStartWorkout,
}) {
  const [frameIndex, setFrameIndex] = useState(0);
  const [mediaFailed, setMediaFailed] = useState(false);

  const frameUrls = useMemo(() => {
    if (!exercise) return [];
    if (Array.isArray(exercise.frameUrls) && exercise.frameUrls.length > 0) {
      return exercise.frameUrls.filter(Boolean);
    }
    if (exercise.mediaUrl) return [exercise.mediaUrl];
    if (exercise.gifUrl) return [exercise.gifUrl];
    return [];
  }, [exercise]);

  useEffect(() => {
    setFrameIndex(0);
    setMediaFailed(false);
  }, [exercise?.id, exercise?.name, visible]);

  useEffect(() => {
    if (!visible || mediaFailed || frameUrls.length < 2) {
      return undefined;
    }
    const timer = setInterval(() => {
      setFrameIndex((prev) => (prev + 1) % frameUrls.length);
    }, 900);
    return () => clearInterval(timer);
  }, [visible, mediaFailed, frameUrls.length]);

  const cues = useMemo(() => {
    if (!exercise) return [];
    if (Array.isArray(exercise.formCues) && exercise.formCues.length > 0) {
      return exercise.formCues.slice(0, 3);
    }
    const fallback = [
      exercise.instructions || 'Move through a controlled full range of motion.',
      exercise.safetyConsiderations || 'Keep spine neutral and brace your core before each rep.',
      'Use a steady 2-second lowering phase and avoid momentum.',
    ];
    return fallback.slice(0, 3);
  }, [exercise]);

  if (!exercise) return null;

  const activeUri = !mediaFailed && frameUrls.length > 0 ? frameUrls[frameIndex] : null;
  const targetMuscles = exercise.targetMuscles || exercise.category || 'Primary muscle group';
  const secondaryMuscles = exercise.secondaryMuscles || 'Core, Stabilizers';

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <View style={styles.backdrop}>
        <SafeAreaView style={styles.safeSheet} edges={['bottom']}>
          <FloatingCard style={styles.sheetCard}>
            <View style={styles.header}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={styles.eyebrow}>FORM DEMO · {String(exercise.category || 'STRENGTH').toUpperCase()}</Text>
                <Text style={styles.title} numberOfLines={2}>
                  {exercise.name}
                </Text>
              </View>
              <NeuCircleButton
                onPress={onClose}
                accessibilityLabel="Close form demo"
                icon={<Ionicons name="close" size={20} color={COLORS.coral} />}
              />
            </View>

            <ScrollView
              showsVerticalScrollIndicator={false}
              contentContainerStyle={styles.scrollBody}
            >
              <View style={[styles.mediaStage, FLOATING_BORDER]}>
                {activeUri ? (
                  <>
                    <Image
                      source={{ uri: activeUri }}
                      style={styles.demoImage}
                      contentFit="contain"
                      autoplay
                      cachePolicy="disk"
                      transition={120}
                      onError={() => setMediaFailed(true)}
                    />
                    {frameUrls.length > 1 ? (
                      <View style={styles.phaseBadge}>
                        <Text style={styles.phaseBadgeText}>
                          {frameIndex === 0 ? 'Start Position' : 'Peak Contraction'}
                        </Text>
                      </View>
                    ) : null}
                  </>
                ) : (
                  <BiomechanicalFallback
                    demoType={exercise.demoType}
                    category={exercise.category}
                  />
                )}
              </View>

              <View style={styles.metaChips}>
                <View style={styles.metaChip}>
                  <Ionicons name="barbell-outline" size={14} color={COLORS.coral} />
                  <Text style={styles.metaChipText}>
                    {exercise.equipment || 'Bodyweight'}
                  </Text>
                </View>
                {exercise.targetSets || exercise.targetReps ? (
                  <View style={styles.metaChip}>
                    <Ionicons name="repeat-outline" size={14} color={COLORS.coral} />
                    <Text style={styles.metaChipText}>
                      {exercise.targetSets || '3'} sets × {exercise.targetReps || '10'} reps
                    </Text>
                  </View>
                ) : null}
              </View>

              <View style={styles.muscleCard}>
                <View style={styles.muscleRow}>
                  <Text style={styles.muscleLabel}>Target Muscles</Text>
                  <Text style={styles.muscleVal}>{targetMuscles}</Text>
                </View>
                <View style={styles.muscleDivider} />
                <View style={styles.muscleRow}>
                  <Text style={styles.muscleLabel}>Secondary</Text>
                  <Text style={styles.muscleVal}>{secondaryMuscles}</Text>
                </View>
              </View>

              <View style={styles.cuesSection}>
                <Text style={styles.cuesHeading}>3 Key Form Cues</Text>
                {cues.map((cue, idx) => (
                  <View key={`${idx}-${cue}`} style={[styles.cueRow, FLOATING_BORDER]}>
                    <View style={styles.cueNumBadge}>
                      <Text style={styles.cueNumText}>{idx + 1}</Text>
                    </View>
                    <Text style={styles.cueText}>{cue}</Text>
                  </View>
                ))}
              </View>
            </ScrollView>

            <View style={styles.footerActions}>
              <Pressable
                onPress={onClose}
                accessibilityRole="button"
                accessibilityLabel="Close demo modal"
                style={[styles.closeBtn, FLOATING_BORDER]}
              >
                <Text style={styles.closeBtnText}>Close</Text>
              </Pressable>
              {typeof onStartWorkout === 'function' ? (
                <GradientPillButton
                  title="Log Exercise"
                  onPress={() => {
                    onClose();
                    onStartWorkout(exercise);
                  }}
                  style={{ flex: 1 }}
                />
              ) : null}
            </View>
          </FloatingCard>
        </SafeAreaView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.5)',
    justifyContent: 'flex-end',
  },
  safeSheet: {
    maxHeight: '90%',
    width: '100%',
    maxWidth: 640,
    alignSelf: 'center',
  },
  sheetCard: {
    borderBottomLeftRadius: 0,
    borderBottomRightRadius: 0,
    padding: SCREEN_PAD,
    gap: 12,
    maxHeight: '100%',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  eyebrow: {
    fontSize: 11,
    fontWeight: '800',
    color: COLORS.coral,
    letterSpacing: 0.6,
  },
  title: {
    fontSize: 20,
    fontWeight: '800',
    color: COLORS.textPrimary,
    marginTop: 2,
  },
  scrollBody: {
    gap: 12,
    paddingBottom: 8,
  },
  mediaStage: {
    height: 196,
    borderRadius: RADII.md,
    backgroundColor: '#FFFFFF',
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  demoImage: {
    width: '100%',
    height: '100%',
  },
  phaseBadge: {
    position: 'absolute',
    bottom: 8,
    right: 8,
    backgroundColor: 'rgba(15, 23, 42, 0.8)',
    borderRadius: RADII.pill,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  phaseBadgeText: {
    color: COLORS.textOnNavy,
    fontSize: 11,
    fontWeight: '700',
  },
  fallbackBox: {
    width: '100%',
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.inset,
  },
  offlineMediaBadge: {
    position: 'absolute',
    bottom: 8,
    right: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: COLORS.surface,
    borderRadius: RADII.pill,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  offlineMediaText: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.textMuted,
  },
  metaChips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  metaChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: COLORS.inset,
    borderRadius: RADII.pill,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  metaChipText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  muscleCard: {
    backgroundColor: COLORS.navy,
    borderRadius: RADII.md,
    padding: 14,
    gap: 10,
  },
  muscleRow: {
    gap: 3,
  },
  muscleLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.amber,
  },
  muscleVal: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.textOnNavy,
  },
  muscleDivider: {
    height: 1,
    backgroundColor: 'rgba(255,255,255,0.12)',
  },
  cuesSection: {
    gap: 8,
  },
  cuesHeading: {
    fontSize: 14,
    fontWeight: '800',
    color: COLORS.textPrimary,
  },
  cueRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    backgroundColor: COLORS.inset,
    borderRadius: RADII.sm,
    padding: 10,
  },
  cueNumBadge: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: COLORS.coral,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cueNumText: {
    color: COLORS.textOnNavy,
    fontSize: 12,
    fontWeight: '800',
  },
  cueText: {
    flex: 1,
    fontSize: 13,
    lineHeight: 19,
    color: COLORS.textPrimary,
    fontWeight: '600',
  },
  footerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingTop: 4,
  },
  closeBtn: {
    minWidth: 96,
    minHeight: 48,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.inset,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 18,
  },
  closeBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
});
