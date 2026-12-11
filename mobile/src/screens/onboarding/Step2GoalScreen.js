import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import OnboardingHeader from './OnboardingHeader';
import { GradientPillButton, NeuCard } from '../../components/TactileUI';
import { useFitForgeStore } from '../../store/onboardingStore';
import { FITNESS_GOALS } from '../../utils/nutritionCalc';
import { COLORS, NAVY_SHADOW, RADII } from '../../theme/tokens';

const GOAL_ICONS = {
  lose: 'flame-outline',
  gain: 'barbell-outline',
  recomp: 'sync-outline',
};

export default function Step2GoalScreen({ navigation }) {
  const insets = useSafeAreaInsets();
  const goal = useFitForgeStore((s) => s.draft.goal);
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
          step={2}
          title="Primary Fitness Goal"
          subtitle="Pick your phase so FitForge sets the right calorie delta and protein target."
          onBack={() => navigation.goBack()}
        />

        <View style={styles.cardsList}>
          {FITNESS_GOALS.map((item) => {
            const selected = goal === item.id;
            return (
              <Pressable
                key={item.id}
                onPress={() => updateDraft({ goal: item.id })}
                accessibilityRole="button"
                accessibilityState={{ selected }}
                style={[styles.cardWrap, NAVY_SHADOW]}
              >
                {selected ? (
                  <LinearGradient
                    colors={COLORS.gradient}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 1 }}
                    style={styles.activeBorder}
                  >
                    <View style={styles.navyInner}>
                      <View style={styles.cardHeader}>
                        <LinearGradient
                          colors={COLORS.gradient}
                          style={styles.iconBadge}
                        >
                          <Ionicons
                            name={GOAL_ICONS[item.id]}
                            size={20}
                            color={COLORS.textOnNavy}
                          />
                        </LinearGradient>
                        <Text style={styles.selectedPill}>Selected</Text>
                      </View>
                      <Text style={styles.cardTitle}>{item.label}</Text>
                      <Text style={styles.cardSummary}>{item.summary}</Text>
                    </View>
                  </LinearGradient>
                ) : (
                  <NeuCard variant="navy" style={styles.inactiveCard}>
                    <View style={styles.cardHeader}>
                      <View style={styles.iconBadgeMuted}>
                        <Ionicons
                          name={GOAL_ICONS[item.id]}
                          size={20}
                          color={COLORS.amber}
                        />
                      </View>
                    </View>
                    <Text style={styles.cardTitle}>{item.label}</Text>
                    <Text style={styles.cardSummary}>{item.summary}</Text>
                  </NeuCard>
                )}
              </Pressable>
            );
          })}
        </View>

        <GradientPillButton
          title="Next: Activity Level"
          onPress={() => navigation.navigate('OnboardingStep3')}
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
  cardsList: {
    gap: 14,
  },
  cardWrap: {
    borderRadius: RADII.card,
  },
  activeBorder: {
    borderRadius: RADII.card,
    padding: 2,
  },
  navyInner: {
    backgroundColor: COLORS.navy,
    borderRadius: RADII.card - 2,
    padding: 18,
  },
  inactiveCard: {
    borderColor: COLORS.navySecondary,
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  iconBadge: {
    width: 40,
    height: 40,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  iconBadgeMuted: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: COLORS.navySecondary,
    justifyContent: 'center',
    alignItems: 'center',
  },
  selectedPill: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.amber,
  },
  cardTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: COLORS.textOnNavy,
    marginBottom: 4,
  },
  cardSummary: {
    fontSize: 13,
    color: COLORS.textMutedOnNavy,
    lineHeight: 19,
  },
  nextButton: {
    marginTop: 24,
  },
});
