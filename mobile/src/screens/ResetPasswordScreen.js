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
import { COLORS, SCREEN_PAD } from '../theme/tokens';

export default function ResetPasswordScreen({ navigation, route }) {
  const [email, setEmail] = useState(route?.params?.email || '');
  const [token, setToken] = useState(route?.params?.devResetToken || '');
  const [newPassword, setNewPassword] = useState('');
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [isError, setIsError] = useState(false);

  useEffect(() => {
    if (route?.params?.email) setEmail(route.params.email);
    if (route?.params?.devResetToken) setToken(route.params.devResetToken);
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
            Paste your reset token and choose a new password for your FitForge account.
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

          <Text style={styles.label}>Reset Token</Text>
          <NeuInput
            placeholder="Paste reset token"
            value={token}
            onChangeText={setToken}
            autoCapitalize="characters"
          />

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
