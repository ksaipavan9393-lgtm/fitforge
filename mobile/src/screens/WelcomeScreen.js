import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { ensureGuestSession } from '../config/api';
import { GradientPillButton, NeuCard } from '../components/TactileUI';
import { COLORS, NEU_SHADOW_SM, RADII } from '../theme/tokens';

const HIGHLIGHTS = [
  {
    id: 1,
    icon: 'barbell-outline',
    title: 'Precision Workout Logging',
    description: 'Rotary rest timers, plate steppers, and live set history.',
  },
  {
    id: 2,
    icon: 'restaurant-outline',
    title: 'Indian & Global Macros',
    description: 'Search idli, roti, paneer, and track real calculated targets.',
  },
  {
    id: 3,
    icon: 'chatbubble-ellipses-outline',
    title: 'Context-Aware AI Coach',
    description: 'Guidance tailored to your BMI, goal, and dietary notes.',
  },
];

export default function WelcomeScreen({ navigation }) {
  const [enteringGuest, setEnteringGuest] = useState(false);

  const handleExploreGuest = async () => {
    if (enteringGuest) return;
    setEnteringGuest(true);
    try {
      await ensureGuestSession();
    } finally {
      setEnteringGuest(false);
      navigation.replace('TabNavigator');
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.content}>
        <View style={styles.header}>
          <Text style={styles.title}>Welcome to FitForge</Text>
          <Text style={styles.subtitle}>
            Tactile training, personalized nutrition, and recovery built for daily momentum.
          </Text>
        </View>

        <View style={styles.cards}>
          {HIGHLIGHTS.map((item, idx) => (
            <NeuCard
              key={item.id}
              variant={idx === 1 ? 'navy' : 'light'}
              style={styles.card}
            >
              <View style={styles.cardRow}>
                <View
                  style={[
                    styles.iconBox,
                    idx === 1 ? styles.iconBoxNavy : styles.iconBoxLight,
                  ]}
                >
                  <Ionicons
                    name={item.icon}
                    size={20}
                    color={idx === 1 ? COLORS.amber : COLORS.coral}
                  />
                </View>
                <View style={styles.cardCopy}>
                  <Text
                    style={[
                      styles.cardTitle,
                      idx === 1 && { color: COLORS.textOnNavy },
                    ]}
                  >
                    {item.title}
                  </Text>
                  <Text
                    style={[
                      styles.cardDesc,
                      idx === 1 && { color: COLORS.textMutedOnNavy },
                    ]}
                  >
                    {item.description}
                  </Text>
                </View>
              </View>
            </NeuCard>
          ))}
        </View>

        <View style={styles.actions}>
          <GradientPillButton
            title="Get Started"
            onPress={() => navigation.navigate('Register')}
          />

          <Pressable
            style={[styles.secondaryButton, NEU_SHADOW_SM]}
            onPress={() => navigation.navigate('Login')}
            accessibilityRole="button"
          >
            <Text style={styles.secondaryText}>Sign in to existing account</Text>
          </Pressable>

          <Pressable
            style={styles.ghostButton}
            onPress={handleExploreGuest}
            accessibilityRole="button"
          >
            <Text style={styles.ghostText}>
              {enteringGuest ? 'Preparing guest session...' : 'Explore without signing in'}
            </Text>
          </Pressable>
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.canvas,
  },
  content: {
    flex: 1,
    padding: 20,
    justifyContent: 'space-between',
  },
  header: {
    marginTop: 18,
  },
  title: {
    fontSize: 30,
    fontWeight: '800',
    color: COLORS.textPrimary,
    marginBottom: 8,
  },
  subtitle: {
    fontSize: 15,
    color: COLORS.textMuted,
    lineHeight: 22,
  },
  cards: {
    gap: 12,
  },
  card: {
    padding: 16,
  },
  cardRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  iconBox: {
    width: 44,
    height: 44,
    borderRadius: 14,
    justifyContent: 'center',
    alignItems: 'center',
  },
  iconBoxLight: {
    backgroundColor: COLORS.recessed,
  },
  iconBoxNavy: {
    backgroundColor: COLORS.navySecondary,
  },
  cardCopy: {
    flex: 1,
  },
  cardTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  cardDesc: {
    fontSize: 13,
    color: COLORS.textMuted,
    marginTop: 3,
    lineHeight: 18,
  },
  actions: {
    gap: 12,
    marginBottom: 8,
  },
  secondaryButton: {
    backgroundColor: COLORS.surface,
    borderRadius: RADII.pill,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    minHeight: 48,
    justifyContent: 'center',
    alignItems: 'center',
  },
  secondaryText: {
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  ghostButton: {
    minHeight: 44,
    justifyContent: 'center',
    alignItems: 'center',
  },
  ghostText: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.coral,
  },
});
