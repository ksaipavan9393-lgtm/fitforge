import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import OnboardingHeader from './OnboardingHeader';
import { GradientPillButton, NeuCard } from '../../components/TactileUI';
import { useFitForgeStore } from '../../store/onboardingStore';
import { ACTIVITY_LEVELS } from '../../utils/nutritionCalc';
import { COLORS, RADII, TABULAR_NUMS } from '../../theme/tokens';

export default function Step3ActivityScreen({ navigation }) {
  const insets = useSafeAreaInsets();
  const activityLevel = useFitForgeStore((s) => s.draft.activityLevel);
  const updateDraft = useFitForgeStore((s) => s.updateDraft);

  return (
    <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
      <ScrollView
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: Math.max(insets.bottom + 32, 40) },
        ]}
        showsVerticalScrollIndicator={false}
      >
        <OnboardingHeader
          step={3}
          title="Weekly Activeness"
          subtitle="Select the schedule that best matches your training and daily movement."
          onBack={() => navigation.goBack()}
        />

        <View style={styles.list}>
          {ACTIVITY_LEVELS.map((item) => {
            const selected = activityLevel === item.id;
            return (
              <Pressable
                key={item.id}
                onPress={() => updateDraft({ activityLevel: item.id })}
                accessibilityRole="button"
                accessibilityState={{ selected }}
              >
                {selected ? (
                  <LinearGradient
                    colors={COLORS.gradient}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 1 }}
                    style={styles.activeGradient}
                  >
                    <View style={styles.selectedHeader}>
                      <Text style={styles.selectedTitle}>{item.label}</Text>
                      <Text style={styles.selectedMultiplier}>{item.multiplier}x</Text>
                    </View>
                    <Text style={styles.selectedDesc}>{item.description}</Text>
                  </LinearGradient>
                ) : (
                  <NeuCard style={styles.inactiveCard}>
                    <View style={styles.selectedHeader}>
                      <Text style={styles.inactiveTitle}>{item.label}</Text>
                      <Text style={styles.inactiveMultiplier}>{item.multiplier}x</Text>
                    </View>
                    <Text style={styles.inactiveDesc}>{item.description}</Text>
                  </NeuCard>
                )}
              </Pressable>
            );
          })}
        </View>

        <GradientPillButton
          title="Next: Preferences & Preview"
          onPress={() => navigation.navigate('OnboardingStep4')}
          style={styles.nextButton}
        />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.canvas,
  },
  scrollContent: {
    padding: 20,
    paddingBottom: 32,
    flexGrow: 1,
    justifyContent: 'space-between',
  },
  list: {
    gap: 12,
  },
  activeGradient: {
    borderRadius: RADII.card,
    padding: 18,
  },
  inactiveCard: {
    padding: 18,
  },
  selectedHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  selectedTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: COLORS.textOnNavy,
  },
  selectedMultiplier: {
    fontSize: 14,
    fontWeight: '800',
    color: COLORS.textOnNavy,
    ...TABULAR_NUMS,
  },
  selectedDesc: {
    fontSize: 13,
    color: 'rgba(248,250,252,0.9)',
  },
  inactiveTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  inactiveMultiplier: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.coral,
    ...TABULAR_NUMS,
  },
  inactiveDesc: {
    fontSize: 13,
    color: COLORS.textMuted,
  },
  nextButton: {
    marginTop: 24,
  },
});
