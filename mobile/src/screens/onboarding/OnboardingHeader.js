import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { NeuCircleButton } from '../../components/TactileUI';
import { COLORS, TABULAR_NUMS } from '../../theme/tokens';

export default function OnboardingHeader({
  step,
  totalSteps = 4,
  title,
  subtitle,
  onBack,
}) {
  return (
    <View style={styles.container}>
      <View style={styles.topRow}>
        {onBack ? (
          <NeuCircleButton
            onPress={onBack}
            accessibilityLabel="Go back"
            icon={<Ionicons name="chevron-back" size={20} color={COLORS.textPrimary} />}
          />
        ) : (
          <View style={styles.spacer} />
        )}
        <Text style={styles.stepText}>
          Step {step} of {totalSteps}
        </Text>
        <View style={styles.spacer} />
      </View>

      <View style={styles.progressTrack}>
        {Array.from({ length: totalSteps }).map((_, idx) => {
          const active = idx < step;
          return active ? (
            <LinearGradient
              key={idx}
              colors={COLORS.gradient}
              start={{ x: 0, y: 0.5 }}
              end={{ x: 1, y: 0.5 }}
              style={styles.segment}
            />
          ) : (
            <View key={idx} style={[styles.segment, styles.segmentPending]} />
          );
        })}
      </View>

      <Text style={styles.title}>{title}</Text>
      {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    marginBottom: 18,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  spacer: {
    width: 48,
    height: 48,
  },
  stepText: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.textMuted,
    ...TABULAR_NUMS,
  },
  progressTrack: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 18,
  },
  segment: {
    flex: 1,
    height: 7,
    borderRadius: 4,
  },
  segmentPending: {
    backgroundColor: COLORS.recessed,
  },
  title: {
    fontSize: 25,
    fontWeight: '800',
    color: COLORS.textPrimary,
    marginBottom: 6,
  },
  subtitle: {
    fontSize: 14,
    color: COLORS.textMuted,
    lineHeight: 20,
  },
});
