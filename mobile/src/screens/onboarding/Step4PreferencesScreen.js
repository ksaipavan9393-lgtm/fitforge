import React, { useMemo, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { useQueryClient } from '@tanstack/react-query';
import OnboardingHeader from './OnboardingHeader';
import {
  GradientPillButton,
  NeuCard,
  NeuInput,
} from '../../components/TactileUI';
import { apiFetch, ensureGuestSession } from '../../config/api';
import { useFitForgeStore } from '../../store/onboardingStore';
import {
  calculateNutritionPlan,
  PREFERENCE_CHIPS,
} from '../../utils/nutritionCalc';
import { COLORS, NEU_SHADOW_SM, RADII, TABULAR_NUMS } from '../../theme/tokens';

export default function Step4PreferencesScreen({ navigation }) {
  const insets = useSafeAreaInsets();
  const queryClient = useQueryClient();
  const draft = useFitForgeStore((s) => s.draft);
  const updateDraft = useFitForgeStore((s) => s.updateDraft);
  const togglePreference = useFitForgeStore((s) => s.togglePreference);
  const completeOnboarding = useFitForgeStore((s) => s.completeOnboarding);
  const [saving, setSaving] = useState(false);

  const plan = useMemo(() => calculateNutritionPlan(draft), [draft]);

  const handleComplete = async () => {
    setSaving(true);
    try {
      const saved = await completeOnboarding();
      try {
        await ensureGuestSession();
        const detectedTimeZone =
          typeof Intl !== 'undefined' && Intl.DateTimeFormat
            ? Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Kolkata'
            : 'Asia/Kolkata';
        await apiFetch('/profile', {
          method: 'PUT',
          body: JSON.stringify({
            fullName: saved.fullName,
            bio: saved.notes,
            timeZone: detectedTimeZone,
            gender: saved.gender,
            age: saved.age,
            heightCm: saved.heightCm,
            currentWeightKg: saved.weightKg,
            targetWeightKg: saved.targetWeightKg,
            fitnessGoal: saved.goal,
            activityLevel: saved.activityLevel,
            bmi: saved.bmi,
            bmr: saved.bmr,
            tdee: saved.tdee,
            dailyCalories: saved.dailyCalories,
            proteinTargetG: saved.proteinGrams,
            carbsTargetG: saved.carbsGrams,
            fatTargetG: saved.fatGrams,
            preferences: saved.preferences,
            notes: saved.notes,
          }),
        });
        queryClient.invalidateQueries({ queryKey: ['measurements', 'weight'] });
        queryClient.invalidateQueries({ queryKey: ['workoutSplits'] });
      } catch {
        // Offline mode still succeeds via local persistence in storage.js.
      }
      navigation.reset({
        index: 0,
        routes: [{ name: 'TabNavigator' }],
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={{ flex: 1 }}
      >
        <ScrollView
          contentContainerStyle={[
            styles.scrollContent,
            { paddingBottom: Math.max(insets.bottom + 32, 40) },
          ]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <OnboardingHeader
            step={4}
            title="Preferences & Plan"
            subtitle="Customize your diet and training split, then review your daily targets."
            onBack={() => navigation.goBack()}
          />

          <NeuCard style={styles.sectionCard}>
            <Text style={styles.sectionTitle}>Dietary &amp; Workout Preferences</Text>
            <View style={styles.chipsWrap}>
              {PREFERENCE_CHIPS.map((chip) => {
                const active = (draft.preferences || []).includes(chip);
                return (
                  <Pressable
                    key={chip}
                    onPress={() => togglePreference(chip)}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                    style={[
                      styles.chipBase,
                      !active && styles.chipInactive,
                      !active && NEU_SHADOW_SM,
                    ]}
                  >
                    {active ? (
                      <LinearGradient
                        colors={COLORS.gradient}
                        start={{ x: 0, y: 0.5 }}
                        end={{ x: 1, y: 0.5 }}
                        style={styles.chipGradient}
                      >
                        <Text style={styles.chipTextActive}>{chip}</Text>
                      </LinearGradient>
                    ) : (
                      <Text style={styles.chipText}>{chip}</Text>
                    )}
                  </Pressable>
                );
              })}
            </View>
          </NeuCard>

          <NeuCard style={styles.sectionCard}>
            <Text style={styles.sectionTitle}>
              Additional Notes / Restrictions / Injuries
            </Text>
            <NeuInput
              value={draft.notes || ''}
              onChangeText={(notes) => updateDraft({ notes })}
              placeholder="Add any food exclusions, allergies, target physique notes, or equipment details..."
              multiline
              accessibilityLabel="Additional notes, restrictions, or injuries"
            />
          </NeuCard>

          <NeuCard variant="navy" style={styles.previewCard}>
            <Text style={styles.previewEyebrow}>Live Calculated Plan Preview</Text>
            <View style={styles.heroRow}>
              <View>
                <Text style={styles.heroValue}>{plan.dailyCalories}</Text>
                <Text style={styles.heroLabel}>kcal / day ({plan.goalLabel})</Text>
              </View>
              <View style={styles.bmrBox}>
                <Text style={styles.bmrLine}>BMR: {plan.bmr}</Text>
                <Text style={styles.bmrLine}>TDEE: {plan.tdee}</Text>
              </View>
            </View>

            <View style={styles.dashedDivider} />

            <View style={styles.macroRow}>
              <View style={styles.macroTile}>
                <Text style={[styles.macroVal, { color: COLORS.coral }]}>
                  {plan.proteinGrams}g
                </Text>
                <Text style={styles.macroName}>Protein</Text>
              </View>
              <View style={styles.macroTile}>
                <Text style={[styles.macroVal, { color: COLORS.amber }]}>
                  {plan.carbsGrams}g
                </Text>
                <Text style={styles.macroName}>Carbs</Text>
              </View>
              <View style={styles.macroTile}>
                <Text style={[styles.macroVal, { color: COLORS.textOnNavy }]}>
                  {plan.fatGrams}g
                </Text>
                <Text style={styles.macroName}>Fat</Text>
              </View>
            </View>
          </NeuCard>

          <GradientPillButton
            title="Complete Setup"
            onPress={handleComplete}
            loading={saving}
            style={styles.completeButton}
          />
        </ScrollView>
      </KeyboardAvoidingView>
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
    paddingBottom: 36,
    gap: 14,
  },
  sectionCard: {
    gap: 12,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  chipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chipBase: {
    borderRadius: RADII.pill,
    overflow: 'hidden',
    minWidth: 48,
    minHeight: 48,
    justifyContent: 'center',
  },
  chipInactive: {
    backgroundColor: COLORS.recessed,
    paddingHorizontal: 14,
  },
  chipGradient: {
    paddingHorizontal: 14,
    minHeight: 48,
    justifyContent: 'center',
    alignItems: 'center',
  },
  chipText: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.textPrimary,
  },
  chipTextActive: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.textOnNavy,
  },
  previewCard: {
    gap: 14,
  },
  previewEyebrow: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.amber,
  },
  heroRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  heroValue: {
    fontSize: 34,
    fontWeight: '800',
    color: COLORS.textOnNavy,
    ...TABULAR_NUMS,
  },
  heroLabel: {
    fontSize: 13,
    color: COLORS.textMutedOnNavy,
    marginTop: 2,
  },
  bmrBox: {
    alignItems: 'flex-end',
    gap: 4,
  },
  bmrLine: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.textOnNavy,
    ...TABULAR_NUMS,
  },
  dashedDivider: {
    borderBottomWidth: 1,
    borderStyle: 'dashed',
    borderColor: COLORS.navyDashed,
  },
  macroRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  macroTile: {
    flex: 1,
    alignItems: 'center',
  },
  macroVal: {
    fontSize: 20,
    fontWeight: '800',
    ...TABULAR_NUMS,
  },
  macroName: {
    fontSize: 12,
    color: COLORS.textMutedOnNavy,
    marginTop: 2,
  },
  completeButton: {
    marginTop: 4,
  },
});
