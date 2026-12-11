import React from 'react';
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
import OnboardingHeader from './OnboardingHeader';
import {
  GradientPillButton,
  NeuCard,
  NeuCircleButton,
  NeuInput,
} from '../../components/TactileUI';
import { useFitForgeStore } from '../../store/onboardingStore';
import { calculateBMI, getBMICategory } from '../../utils/nutritionCalc';
import { COLORS, NEU_SHADOW_SM, RADII, TABULAR_NUMS } from '../../theme/tokens';

function MetricStepperRow({ label, unit, value, min, max, step = 1, onChange }) {
  const numericValue = Number(value) || 0;

  const handleTextChange = (text) => {
    const cleaned = text.replace(/[^0-9.]/g, '');
    if (!cleaned) {
      onChange('');
      return;
    }
    const parsed = Number(cleaned);
    if (!Number.isNaN(parsed)) {
      onChange(parsed);
    }
  };

  const adjust = (delta) => {
    const next = Math.max(min, Math.min(max, Number((numericValue + delta).toFixed(1))));
    onChange(next);
  };

  return (
    <NeuCard style={styles.metricCard}>
      <View style={styles.metricTop}>
        <Text style={styles.metricLabel}>{label}</Text>
        <Text style={styles.metricUnit}>{unit}</Text>
      </View>
      <View style={styles.stepperRow}>
        <NeuCircleButton
          label="-"
          delayPressIn={60}
          onPress={() => adjust(-step)}
          accessibilityLabel={`Decrease ${label}`}
        />
        <NeuInput
          value={value === '' ? '' : String(value)}
          onChangeText={handleTextChange}
          keyboardType="numeric"
          style={styles.numericInputBox}
          inputStyle={styles.numericInputText}
          accessibilityLabel={`${label} input`}
        />
        <NeuCircleButton
          label="+"
          delayPressIn={60}
          onPress={() => adjust(step)}
          accessibilityLabel={`Increase ${label}`}
        />
      </View>
    </NeuCard>
  );
}

export default function Step1BodyMetricsScreen({ navigation }) {
  const insets = useSafeAreaInsets();
  const draft = useFitForgeStore((s) => s.draft);
  const updateDraft = useFitForgeStore((s) => s.updateDraft);

  const bmi = calculateBMI(draft.weightKg, draft.heightCm);
  const bmiCategory = getBMICategory(bmi);

  const canGoBack = navigation.canGoBack();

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
            step={1}
            title="Body Metrics"
            subtitle="Used with Mifflin-St Jeor equations to tailor your calorie and macro targets."
            onBack={canGoBack ? () => navigation.goBack() : null}
          />

          <NeuCard style={styles.genderCard}>
            <Text style={styles.metricLabel}>Gender</Text>
            <View style={styles.genderRow}>
              {['Male', 'Female'].map((option) => {
                const selected = draft.gender === option;
                return (
                  <Pressable
                    key={option}
                    onPress={() => updateDraft({ gender: option })}
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                    style={[
                      styles.genderButton,
                      !selected && styles.genderButtonInactive,
                      !selected && NEU_SHADOW_SM,
                    ]}
                  >
                    {selected ? (
                      <LinearGradient
                        colors={COLORS.gradient}
                        start={{ x: 0, y: 0.5 }}
                        end={{ x: 1, y: 0.5 }}
                        style={styles.genderGradient}
                      >
                        <Text style={styles.genderTextActive}>{option}</Text>
                      </LinearGradient>
                    ) : (
                      <Text style={styles.genderText}>{option}</Text>
                    )}
                  </Pressable>
                );
              })}
            </View>
          </NeuCard>

          <MetricStepperRow
            label="Age"
            unit="years"
            value={draft.age}
            min={13}
            max={95}
            step={1}
            onChange={(age) => updateDraft({ age })}
          />

          <MetricStepperRow
            label="Height"
            unit="cm"
            value={draft.heightCm}
            min={110}
            max={230}
            step={1}
            onChange={(heightCm) => updateDraft({ heightCm })}
          />

          <MetricStepperRow
            label="Current Weight"
            unit="kg"
            value={draft.weightKg}
            min={30}
            max={250}
            step={0.5}
            onChange={(weightKg) => updateDraft({ weightKg })}
          />

          <MetricStepperRow
            label="Target Weight"
            unit="kg"
            value={draft.targetWeightKg}
            min={30}
            max={250}
            step={0.5}
            onChange={(targetWeightKg) => updateDraft({ targetWeightKg })}
          />

          <NeuCard variant="navy" style={styles.bmiCard}>
            <View>
              <Text style={styles.bmiLabel}>Live Calculated BMI</Text>
              <Text style={styles.bmiSub}>{bmiCategory}</Text>
            </View>
            <Text style={styles.bmiValue}>{bmi > 0 ? bmi.toFixed(1) : '--'}</Text>
          </NeuCard>

          <GradientPillButton
            title="Next: Select Goal"
            onPress={() => navigation.navigate('OnboardingStep2')}
            style={styles.nextButton}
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
    paddingBottom: 32,
    gap: 12,
    width: '100%',
    maxWidth: 1440,
    alignSelf: 'center',
  },
  genderCard: {
    gap: 10,
  },
  genderRow: {
    flexDirection: 'row',
    gap: 12,
  },
  genderButton: {
    flex: 1,
    minWidth: 48,
    minHeight: 48,
    borderRadius: RADII.pill,
    overflow: 'hidden',
    justifyContent: 'center',
    alignItems: 'center',
  },
  genderButtonInactive: {
    backgroundColor: COLORS.recessed,
  },
  genderGradient: {
    width: '100%',
    minHeight: 48,
    justifyContent: 'center',
    alignItems: 'center',
  },
  genderText: {
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  genderTextActive: {
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.textOnNavy,
  },
  metricCard: {
    gap: 12,
    paddingVertical: 18,
  },
  metricTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  metricLabel: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  metricUnit: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.textMuted,
  },
  stepperRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    marginVertical: 8,
  },
  numericInputBox: {
    flex: 1,
  },
  numericInputText: {
    textAlign: 'center',
    fontSize: 18,
    fontWeight: '800',
    ...TABULAR_NUMS,
  },
  bmiCard: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 4,
  },
  bmiLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.textMutedOnNavy,
  },
  bmiSub: {
    fontSize: 16,
    fontWeight: '700',
    color: COLORS.amber,
    marginTop: 2,
  },
  bmiValue: {
    fontSize: 30,
    fontWeight: '800',
    color: COLORS.textOnNavy,
    ...TABULAR_NUMS,
  },
  nextButton: {
    marginTop: 6,
  },
});
