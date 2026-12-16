import React, { useState } from 'react';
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
import { Ionicons } from '@expo/vector-icons';
import { apiFetch } from '../config/api';
import {
  clearOnboardingProfile,
  getOnboardingProfile,
  saveAuthSession,
} from '../utils/storage';
import { useFitForgeStore } from '../store/onboardingStore';
import {
  GradientPillButton,
  NeuCard,
  NeuCircleButton,
  NeuInput,
} from '../components/TactileUI';
import FitForgeLogo from '../components/FitForgeLogo';
import LegalModal from './LegalModal';
import { COLORS, FLOATING_BORDER, RADII } from '../theme/tokens';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function LoginScreen({ navigation, route }) {
  const insets = useSafeAreaInsets();
  const [mode, setMode] = useState(
    route?.params?.initialMode === 'register' ? 'register' : 'login'
  );
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [legalOpen, setLegalOpen] = useState(false);
  const setProfileFromServer = useFitForgeStore((s) => s.setProfileFromServer);
  const updateDraft = useFitForgeStore((s) => s.updateDraft);

  const isRegister = mode === 'register';

  const switchMode = (nextMode) => {
    setMode(nextMode);
    setErrorMessage('');
  };

  const handleSubmit = async () => {
    setErrorMessage('');
    const trimmedEmail = email.trim();
    const trimmedName = fullName.trim();

    if (isRegister && trimmedName.length < 2) {
      setErrorMessage('Please enter your name (at least 2 characters).');
      return;
    }
    if (!EMAIL_RE.test(trimmedEmail)) {
      setErrorMessage('Please enter a valid email address.');
      return;
    }
    if (isRegister ? password.length < 8 : !password) {
      setErrorMessage(
        isRegister
          ? 'Password must be at least 8 characters.'
          : 'Please enter your password.'
      );
      return;
    }

    setLoading(true);
    try {
      const endpoint = isRegister ? '/auth/register' : '/auth/login';
      const body = isRegister
        ? { fullName: trimmedName, name: trimmedName, email: trimmedEmail, password }
        : { email: trimmedEmail, password };

      const data = await apiFetch(endpoint, {
        method: 'POST',
        timeoutMs: 15000,
        body: JSON.stringify(body),
      });

      const token = data.token || data.accessToken;
      const userObj = data.user || {
        id: data.id,
        email: data.email,
        fullName: data.fullName || trimmedName,
      };
      await saveAuthSession(token, userObj, data.refreshToken);

      if (isRegister) {
        await clearOnboardingProfile();
        updateDraft({ fullName: userObj.fullName, email: userObj.email });
        navigation.replace('OnboardingStep1');
        return;
      }

      try {
        const remoteProfile = await apiFetch('/profile', { timeoutMs: 15000 });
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
      const msg =
        err?.data?.message ||
        err?.data?.error ||
        (err?.status === 409
          ? 'An account with this email already exists'
          : err?.status === 401
            ? 'Incorrect email or password'
            : err?.message || (isRegister ? 'Registration failed.' : 'Sign in failed.'));
      setErrorMessage(msg);
    } finally {
      setLoading(false);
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
            styles.inner,
            { paddingBottom: Math.max(insets.bottom + 24, 32) },
          ]}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          showsVerticalScrollIndicator={false}
        >
          {navigation.canGoBack() ? (
            <View style={styles.topBar}>
              <NeuCircleButton
                onPress={() => navigation.goBack()}
                accessibilityLabel="Back"
                icon={<Ionicons name="chevron-back" size={20} color={COLORS.textPrimary} />}
              />
            </View>
          ) : null}

          <NeuCard style={styles.card}>
            <FitForgeLogo variant="banner" height={124} style={styles.logoBanner} />
            <Text style={styles.title}>
              {isRegister ? 'Create your account' : 'Sign in to FitForge'}
            </Text>

            <View style={[styles.modeSwitch, FLOATING_BORDER]}>
              <Pressable
                onPress={() => switchMode('login')}
                accessibilityRole="button"
                accessibilityState={{ selected: !isRegister }}
                accessibilityLabel="Switch to Sign In"
                style={[styles.modeBtn, !isRegister && styles.modeBtnActive]}
              >
                <Text style={[styles.modeText, !isRegister && styles.modeTextActive]}>
                  Sign In
                </Text>
              </Pressable>
              <Pressable
                onPress={() => switchMode('register')}
                accessibilityRole="button"
                accessibilityState={{ selected: isRegister }}
                accessibilityLabel="Switch to Create Account"
                style={[styles.modeBtn, isRegister && styles.modeBtnActive]}
              >
                <Text style={[styles.modeText, isRegister && styles.modeTextActive]}>
                  Create Account
                </Text>
              </Pressable>
            </View>

            {errorMessage ? (
              <View style={styles.errorBox}>
                <Ionicons name="alert-circle" size={16} color={COLORS.danger} />
                <Text style={styles.errorText}>{errorMessage}</Text>
              </View>
            ) : null}

            {isRegister ? (
              <>
                <Text style={styles.label}>Full Name</Text>
                <NeuInput
                  placeholder="Alex Sharma"
                  value={fullName}
                  onChangeText={setFullName}
                  autoCorrect={false}
                  spellCheck={false}
                  autoCapitalize="words"
                  textContentType="name"
                  accessibilityLabel="Full Name"
                  style={styles.inputGap}
                />
              </>
            ) : null}

            <Text style={styles.label}>Email</Text>
            <NeuInput
              placeholder="you@example.com"
              value={email}
              onChangeText={setEmail}
              keyboardType="email-address"
              autoCapitalize="none"
              autoComplete="email"
              accessibilityLabel="Email"
              style={styles.inputGap}
            />

            <Text style={styles.label}>Password</Text>
            <NeuInput
              placeholder={isRegister ? 'Minimum 8 characters' : 'Enter password'}
              value={password}
              onChangeText={setPassword}
              secureTextEntry
              autoComplete={isRegister ? 'new-password' : 'current-password'}
              accessibilityLabel="Password"
              style={styles.inputGap}
            />

            <GradientPillButton
              title={isRegister ? 'Create Account' : 'Sign In'}
              onPress={handleSubmit}
              loading={loading}
              style={styles.submitBtn}
            />

            {isRegister ? (
              <View style={styles.legalAckWrap}>
                <Text style={styles.legalAckText}>
                  By creating an account, you acknowledge FitForge is for fitness &amp; nutrition tracking only (not medical advice) and agree to our{' '}
                </Text>
                <Pressable
                  onPress={() => setLegalOpen(true)}
                  accessibilityRole="button"
                  accessibilityLabel="Read Privacy Policy and Terms of Use"
                  style={styles.legalLinkBtn}
                >
                  <Text style={styles.legalLinkText}>Privacy Policy &amp; Terms of Use</Text>
                </Pressable>
              </View>
            ) : (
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
                  onPress={() => switchMode('register')}
                  accessibilityRole="button"
                >
                  <Text style={styles.linkText}>Create account</Text>
                </Pressable>
              </View>
            )}
          </NeuCard>
        </ScrollView>
      </KeyboardAvoidingView>

      <LegalModal visible={legalOpen} onClose={() => setLegalOpen(false)} />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.canvas,
  },
  inner: {
    flexGrow: 1,
    padding: 20,
    justifyContent: 'center',
    width: '100%',
    maxWidth: 540,
    alignSelf: 'center',
  },
  topBar: {
    alignSelf: 'flex-start',
    marginBottom: 14,
  },
  card: {
    padding: 24,
  },
  logoBanner: {
    marginBottom: 14,
  },
  title: {
    fontSize: 25,
    fontWeight: '800',
    color: COLORS.textPrimary,
    marginBottom: 16,
  },
  modeSwitch: {
    flexDirection: 'row',
    backgroundColor: COLORS.inset,
    borderRadius: RADII.pill,
    padding: 4,
    gap: 4,
    marginBottom: 16,
  },
  modeBtn: {
    flex: 1,
    minHeight: 48,
    borderRadius: RADII.pill,
    justifyContent: 'center',
    alignItems: 'center',
  },
  modeBtnActive: {
    backgroundColor: COLORS.navy,
  },
  modeText: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.textMuted,
  },
  modeTextActive: {
    color: COLORS.textOnNavy,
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
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: 'rgba(225, 29, 72, 0.08)',
    borderWidth: 1,
    borderColor: 'rgba(225, 29, 72, 0.25)',
    borderRadius: RADII.sm,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 14,
  },
  errorText: {
    flex: 1,
    color: COLORS.danger,
    fontSize: 13,
    fontWeight: '600',
  },
  linksRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 14,
  },
  linkButton: {
    minHeight: 48,
    minWidth: 48,
    justifyContent: 'center',
  },
  linkText: {
    color: COLORS.coralText,
    fontSize: 14,
    fontWeight: '700',
  },
  legalAckWrap: {
    marginTop: 14,
    alignItems: 'center',
    width: '100%',
  },
  legalAckText: {
    fontSize: 12,
    lineHeight: 18,
    color: COLORS.textMuted,
    textAlign: 'center',
    width: '100%',
  },
  legalLinkBtn: {
    minWidth: 48,
    minHeight: 48,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 10,
  },
  legalLinkText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.coralText,
    textDecorationLine: 'underline',
    textAlign: 'center',
  },
});
