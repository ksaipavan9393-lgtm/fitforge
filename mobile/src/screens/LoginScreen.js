import React, { useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import { apiFetch } from '../config/api';
import { getOnboardingProfile, setStoredToken } from '../utils/storage';
import { useFitForgeStore } from '../store/onboardingStore';
import {
  GradientPillButton,
  NeuCard,
  NeuCircleButton,
  NeuInput,
} from '../components/TactileUI';
import { COLORS } from '../theme/tokens';

export default function LoginScreen({ navigation }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const setProfileFromServer = useFitForgeStore((s) => s.setProfileFromServer);

  const handleLogin = async () => {
    setErrorMessage('');
    if (!email.trim() || !password) {
      setErrorMessage('Please enter both email and password.');
      return;
    }

    setLoading(true);
    try {
      const data = await apiFetch('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email: email.trim(), password }),
      });

      await setStoredToken('accessToken', data.accessToken);
      await setStoredToken('refreshToken', data.refreshToken);
      const userObj = data.user || {
        id: data.id,
        email: data.email,
        fullName: data.fullName,
      };
      await AsyncStorage.setItem('user', JSON.stringify(userObj));

      try {
        const remoteProfile = await apiFetch('/profile');
        if (remoteProfile?.onboardingCompleted) {
          await setProfileFromServer(remoteProfile);
          navigation.replace('TabNavigator');
          return;
        }
      } catch {
        // Fallback to local onboarding check.
      }

      const profile = await getOnboardingProfile();
      navigation.replace(profile?.completed ? 'TabNavigator' : 'OnboardingStep1');
    } catch (err) {
      setErrorMessage(err.message || 'Login failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.inner}
      >
        <View style={styles.topBar}>
          <NeuCircleButton
            onPress={() => navigation.goBack()}
            accessibilityLabel="Back"
            icon={<Ionicons name="chevron-back" size={20} color={COLORS.textPrimary} />}
          />
        </View>

        <NeuCard style={styles.card}>
          <Text style={styles.brand}>FitForge</Text>
          <Text style={styles.title}>Sign in to FitForge</Text>

          {errorMessage ? <Text style={styles.errorText}>{errorMessage}</Text> : null}

          <Text style={styles.label}>Email</Text>
          <NeuInput
            placeholder="you@example.com"
            value={email}
            onChangeText={setEmail}
            keyboardType="email-address"
            autoCapitalize="none"
            autoComplete="email"
            style={styles.inputGap}
          />

          <Text style={styles.label}>Password</Text>
          <NeuInput
            placeholder="Enter password"
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            autoComplete="password"
            style={styles.inputGap}
          />

          <GradientPillButton
            title="Sign In"
            onPress={handleLogin}
            loading={loading}
            style={styles.submitBtn}
          />

          <View style={styles.linksRow}>
            <Pressable
              style={styles.linkButton}
              onPress={() => navigation.navigate('ForgotPassword')}
              accessibilityRole="button"
            >
              <Text style={styles.linkText}>Forgot password?</Text>
            </Pressable>

            <Pressable
              style={styles.linkButton}
              onPress={() => navigation.navigate('Register')}
              accessibilityRole="button"
            >
              <Text style={styles.linkText}>Create account</Text>
            </Pressable>
          </View>
        </NeuCard>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.canvas,
  },
  inner: {
    flex: 1,
    padding: 20,
    justifyContent: 'center',
  },
  topBar: {
    position: 'absolute',
    top: 16,
    left: 20,
  },
  card: {
    padding: 24,
  },
  brand: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.coral,
    marginBottom: 4,
  },
  title: {
    fontSize: 25,
    fontWeight: '800',
    color: COLORS.textPrimary,
    marginBottom: 20,
  },
  label: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.textMuted,
    marginBottom: 6,
  },
  inputGap: {
    marginBottom: 14,
  },
  submitBtn: {
    marginTop: 6,
  },
  errorText: {
    color: COLORS.danger,
    fontSize: 13,
    marginBottom: 12,
    fontWeight: '600',
  },
  linksRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 14,
  },
  linkButton: {
    minHeight: 44,
    justifyContent: 'center',
  },
  linkText: {
    color: COLORS.coral,
    fontSize: 14,
    fontWeight: '700',
  },
});
