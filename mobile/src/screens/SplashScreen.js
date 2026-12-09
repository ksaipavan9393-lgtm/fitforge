import React, { useEffect, useRef } from 'react';
import { Animated, StyleSheet, Text } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { getOnboardingProfile, getStoredToken } from '../utils/storage';
import { COLORS, NAVY_SHADOW } from '../theme/tokens';

export default function SplashScreen({ navigation }) {
  const opacity = useRef(new Animated.Value(0)).current;
  const scale = useRef(new Animated.Value(0.88)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(opacity, {
        toValue: 1,
        duration: 420,
        useNativeDriver: false,
      }),
      Animated.spring(scale, {
        toValue: 1,
        friction: 6,
        useNativeDriver: false,
      }),
    ]).start();

    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        const [token, profile] = await Promise.all([
          getStoredToken('accessToken'),
          getOnboardingProfile(),
        ]);
        if (cancelled) return;
        if (!token) {
          navigation.replace('Welcome');
        } else if (!profile?.completed) {
          navigation.replace('OnboardingStep1');
        } else {
          navigation.replace('TabNavigator');
        }
      } catch {
        if (!cancelled) {
          navigation.replace('Welcome');
        }
      }
    }, 800);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [navigation, opacity, scale]);

  return (
    <SafeAreaView style={styles.container}>
      <Animated.View style={[styles.badgeWrap, NAVY_SHADOW, { opacity, transform: [{ scale }] }]}>
        <LinearGradient
          colors={COLORS.gradient}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.logoBadge}
        >
          <Text style={styles.logoText}>FF</Text>
        </LinearGradient>
      </Animated.View>
      <Text style={styles.brandName}>FitForge</Text>
      <Text style={styles.tagline}>Train. Fuel. Recover.</Text>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.canvas,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  badgeWrap: {
    borderRadius: 30,
    marginBottom: 18,
  },
  logoBadge: {
    width: 96,
    height: 96,
    borderRadius: 30,
    justifyContent: 'center',
    alignItems: 'center',
  },
  logoText: {
    color: COLORS.textOnNavy,
    fontSize: 34,
    fontWeight: '800',
    letterSpacing: 1,
  },
  brandName: {
    fontSize: 30,
    fontWeight: '800',
    color: COLORS.textPrimary,
  },
  tagline: {
    fontSize: 14,
    color: COLORS.textMuted,
    marginTop: 6,
  },
});
