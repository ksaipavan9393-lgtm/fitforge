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
import { Ionicons } from '@expo/vector-icons';
import { apiFetch } from '../config/api';
import {
  FloatingCard,
  GradientPillButton,
  NeuCircleButton,
  NeuInput,
} from '../components/TactileUI';
import { COLORS, SCREEN_PAD } from '../theme/tokens';

export default function ForgotPasswordScreen({ navigation }) {
  const [email, setEmail] = useState('');
  const [sending, setSending] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [devToken, setDevToken] = useState('');
  const [isError, setIsError] = useState(false);

  const handleSendReset = async () => {
    setFeedback('');
    setIsError(false);
    setDevToken('');
    if (!email.trim()) {
      setIsError(true);
      setFeedback('Enter your registered email address.');
      return;
    }

    setSending(true);
    try {
      const res = await apiFetch('/auth/forgot-password', {
        method: 'POST',
        timeoutMs: 15000,
        body: JSON.stringify({ email: email.trim() }),
      });
      setFeedback(
        res?.devResetToken
          ? 'Reset code generated. Continue below to set a new password.'
          : res?.message || 'If an account exists for that email, a 6-digit reset code was sent to your inbox.'
      );
      if (res?.devResetToken) {
        setDevToken(res.devResetToken);
      }
    } catch (err) {
      setIsError(true);
      setFeedback(err.message || 'Could not process reset request.');
    } finally {
      setSending(false);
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
          <Text style={styles.title}>Forgot Password</Text>
          <Text style={styles.subtitle}>
            Enter your registered email address to receive a 6-digit password reset code.
          </Text>

          {feedback ? (
            <Text style={isError ? styles.errorText : styles.infoText}>{feedback}</Text>
          ) : null}

          <NeuInput
            placeholder="you@example.com"
            value={email}
            onChangeText={setEmail}
            keyboardType="email-address"
            autoCapitalize="none"
            style={styles.inputGap}
          />

          <GradientPillButton
            title="Send Reset Token"
            onPress={handleSendReset}
            loading={sending}
          />

          <Pressable
            style={styles.secondaryAction}
            onPress={() =>
              navigation.navigate('ResetPassword', {
                email: email.trim(),
                devResetToken: devToken,
              })
            }
            accessibilityRole="button"
          >
            <Text style={styles.secondaryActionText}>
              {devToken ? 'Enter New Password Now →' : 'Enter 6-Digit Reset Code →'}
            </Text>
          </Pressable>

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
    gap: 12,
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
  },
  inputGap: {
    marginTop: 4,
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
  secondaryAction: {
    alignItems: 'center',
    paddingVertical: 8,
  },
  secondaryActionText: {
    color: COLORS.coral,
    fontSize: 14,
    fontWeight: '700',
  },
  backButton: {
    alignItems: 'center',
    paddingVertical: 4,
  },
  backButtonText: {
    color: COLORS.textMuted,
    fontSize: 13,
    fontWeight: '600',
  },
});
