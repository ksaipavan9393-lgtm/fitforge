import React, { useEffect, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { apiFetch } from '../config/api';
import {
  FloatingCard,
  GradientPillButton,
  NeuCircleButton,
  NeuInput,
} from '../components/TactileUI';
import { COLORS, RADII, SCREEN_PAD } from '../theme/tokens';

const SHOW_DEV_TOKEN = process.env.EXPO_PUBLIC_SHOW_DEV_TOKEN === 'true';

export default function ResetPasswordScreen({ navigation, route }) {
  const initialDevToken = route?.params?.devResetToken || '';
  const [email, setEmail] = useState(route?.params?.email || '');
  const [token, setToken] = useState(initialDevToken);
  const [showManualToken, setShowManualToken] = useState(!initialDevToken || SHOW_DEV_TOKEN);
  const [newPassword, setNewPassword] = useState('');
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [isError, setIsError] = useState(false);

  useEffect(() => {
    if (route?.params?.email) setEmail(route.params.email);
    const incomingToken = route?.params?.devResetToken || '';
    if (incomingToken) {
      setToken(incomingToken);
      setShowManualToken(SHOW_DEV_TOKEN);
    } else {
      setToken('');
      setShowManualToken(true);
    }
  }, [route?.params?.email, route?.params?.devResetToken]);

  const handleReset = async () => {
    setFeedback('');
    setIsError(false);

    if (!email.trim() || !token.trim() || newPassword.length < 8) {
      setIsError(true);
      setFeedback('Enter email, reset token, and a new password (min 8 characters).');
      return;
    }

    setSaving(true);
    try {
      await apiFetch('/auth/reset-password', {
        method: 'POST',
        timeoutMs: 15000,
        body: JSON.stringify({
          email: email.trim(),
          token: token.trim(),
          newPassword,
        }),
      });
      setFeedback('Password updated cleanly! Redirecting to Sign In...');
      setTimeout(() => {
        navigation.navigate('Login');
      }, 900);
    } catch (err) {
      setIsError(true);
      setFeedback(err.message || 'Could not reset password.');
    } finally {
      setSaving(false);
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

        <FloatingCard style={styles.card}>
          <Text style={styles.title}>Reset Password</Text>
          <Text style={styles.subtitle}>
            {!showManualToken && token
              ? 'Your dev reset code was applied. Choose a new password for your FitForge account.'
              : 'Enter the 6-digit reset code from your email inbox and choose a new password.'}
          </Text>

          {feedback ? (
            <Text style={isError ? styles.errorText : styles.infoText}>{feedback}</Text>
          ) : null}

          <Text style={styles.label}>Email</Text>
          <NeuInput
            placeholder="you@example.com"
            value={email}
            onChangeText={setEmail}
            keyboardType="email-address"
            autoCapitalize="none"
          />

          {!showManualToken && token ? (
            <View style={styles.devBadge}>
              <Ionicons name="shield-checkmark" size={16} color={COLORS.success} />
              <Text style={styles.devBadgeText}>Dev Reset Token Applied</Text>
              <Pressable
                onPress={() => {
                  setToken('');
                  setShowManualToken(true);
                }}
                accessibilityRole="button"
                accessibilityLabel="Enter reset token manually"
                style={styles.devBadgeAction}
              >
                <Text style={styles.devBadgeActionText}>Enter manually</Text>
              </Pressable>
            </View>
          ) : (
            <>
              <Text style={styles.label}>6-Digit Reset Code</Text>
              <NeuInput
                placeholder="Enter 6-digit code from email"
                value={token}
                onChangeText={setToken}
                autoCapitalize="characters"
              />
            </>
          )}

          <Text style={styles.label}>New Password</Text>
          <NeuInput
            placeholder="Min 8 characters"
            value={newPassword}
            onChangeText={setNewPassword}
            secureTextEntry
          />

          <GradientPillButton
            title="Update Password"
            onPress={handleReset}
            loading={saving}
            style={{ marginTop: 6 }}
          />

          <Pressable
            style={styles.backButton}
            onPress={() => navigation.navigate('Login')}
            accessibilityRole="button"
          >
            <Text style={styles.backButtonText}>Back to Sign In</Text>
          </Pressable>
        </FloatingCard>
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
    justifyContent: 'center',
    padding: SCREEN_PAD,
  },
  topBar: {
    position: 'absolute',
    top: 16,
    left: SCREEN_PAD,
  },
  card: {
    padding: 22,
    gap: 10,
  },
  title: {
    fontSize: 24,
    fontWeight: '800',
    color: COLORS.textPrimary,
  },
  subtitle: {
    fontSize: 13,
    color: COLORS.textMuted,
    lineHeight: 19,
    marginBottom: 4,
  },
  label: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  devBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
    backgroundColor: 'rgba(16, 185, 129, 0.12)',
    borderRadius: RADII.pill,
    paddingHorizontal: 14,
    paddingVertical: 8,
    minHeight: 48,
  },
  devBadgeText: {
    flex: 1,
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.success,
  },
  devBadgeAction: {
    minHeight: 36,
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
  devBadgeActionText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.coral,
  },
  infoText: {
    fontSize: 13,
    color: COLORS.success,
    fontWeight: '600',
  },
  errorText: {
    fontSize: 13,
    color: COLORS.danger,
    fontWeight: '600',
  },
  backButton: {
    alignItems: 'center',
    paddingVertical: 8,
  },
  backButtonText: {
    color: COLORS.textMuted,
    fontSize: 13,
    fontWeight: '600',
  },
});
