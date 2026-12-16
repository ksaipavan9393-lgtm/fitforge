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
  FloatingCard,
  GradientPillButton,
  NeuCircleButton,
  NeuInput,
} from '../components/TactileUI';
import { COLORS, RADII, SCREEN_PAD } from '../theme/tokens';

const SHOW_DEV_TOKEN = process.env.EXPO_PUBLIC_SHOW_DEV_TOKEN === 'true';

export default function ForgotPasswordScreen({ navigation }) {
  const insets = useSafeAreaInsets();
  const [stage, setStage] = useState(1);
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [hasDevToken, setHasDevToken] = useState(false);
  const [showManualCodeInput, setShowManualCodeInput] = useState(true);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const [sending, setSending] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [updating, setUpdating] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [isError, setIsError] = useState(false);

  const handleEmailChange = (nextEmail) => {
    setEmail(nextEmail);
    if (stage > 1) {
      setStage(1);
      setCode('');
      setHasDevToken(false);
      setShowManualCodeInput(true);
      setNewPassword('');
      setConfirmPassword('');
      setFeedback('');
      setIsError(false);
    }
  };

  const handleSendCode = async (isResend = false) => {
    setFeedback('');
    setIsError(false);
    const trimmedEmail = email.trim();
    if (!trimmedEmail || !trimmedEmail.includes('@')) {
      setIsError(true);
      setFeedback('Enter your registered email address.');
      return;
    }

    setSending(true);
    try {
      const res = await apiFetch('/auth/forgot-password', {
        method: 'POST',
        timeoutMs: 15000,
        body: JSON.stringify({ email: trimmedEmail }),
      });

      const returnedDevToken = res?.devResetToken || '';
      if (returnedDevToken) {
        setCode(returnedDevToken);
        setHasDevToken(true);
        setShowManualCodeInput(SHOW_DEV_TOKEN);
        setFeedback('6-digit reset code generated. Verify below to continue.');
      } else {
        setCode('');
        setHasDevToken(false);
        setShowManualCodeInput(true);
        setFeedback(
          res?.message ||
            (isResend
              ? 'A fresh 6-digit reset code has been sent to your inbox.'
              : 'If an account exists for that email, a 6-digit reset code has been sent to your inbox.')
        );
      }
      setStage(2);
    } catch (err) {
      setIsError(true);
      setFeedback(err.message || 'Could not process reset request.');
    } finally {
      setSending(false);
    }
  };

  const handleVerifyOtp = async () => {
    setFeedback('');
    setIsError(false);
    const trimmedEmail = email.trim();
    const trimmedCode = code.trim();
    if (!trimmedEmail || !trimmedCode) {
      setIsError(true);
      setFeedback('Enter the 6-digit reset code.');
      return;
    }

    setVerifying(true);
    try {
      await apiFetch('/auth/verify-reset-code', {
        method: 'POST',
        timeoutMs: 15000,
        body: JSON.stringify({ email: trimmedEmail, code: trimmedCode }),
      });
      setStage(3);
      setFeedback('Code verified! Choose your new password below.');
    } catch (err) {
      setIsError(true);
      setFeedback(err.message || 'Invalid or expired 6-digit reset code.');
    } finally {
      setVerifying(false);
    }
  };

  const handleUpdatePassword = async () => {
    setFeedback('');
    setIsError(false);
    if (newPassword.length < 8) {
      setIsError(true);
      setFeedback('New password must be at least 8 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setIsError(true);
      setFeedback('Passwords do not match.');
      return;
    }

    setUpdating(true);
    try {
      await apiFetch('/auth/reset-password', {
        method: 'POST',
        timeoutMs: 15000,
        body: JSON.stringify({
          email: email.trim(),
          code: code.trim(),
          newPassword,
        }),
      });
      setIsError(false);
      setFeedback('Password updated cleanly! Redirecting to Sign In...');
      setTimeout(() => {
        navigation.navigate('Login');
      }, 900);
    } catch (err) {
      setIsError(true);
      setFeedback(err.message || 'Could not update password.');
    } finally {
      setUpdating(false);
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
            styles.scrollInner,
            { paddingBottom: Math.max(insets.bottom + 32, 40) },
          ]}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          showsVerticalScrollIndicator={false}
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
              {stage === 1
                ? 'Enter your registered email address to receive a 6-digit verification code.'
                : stage === 2
                  ? 'Enter the 6-digit code sent to your inbox to verify your identity.'
                  : 'Create a strong new password for your FitForge account.'}
            </Text>

            {feedback ? (
              <View style={[styles.feedbackBox, isError ? styles.feedbackError : styles.feedbackOk]}>
                <Ionicons
                  name={isError ? 'alert-circle' : 'checkmark-circle'}
                  size={16}
                  color={isError ? COLORS.danger : COLORS.success}
                />
                <Text style={isError ? styles.errorText : styles.infoText}>{feedback}</Text>
              </View>
            ) : null}

            <Text style={styles.label}>Email</Text>
            <NeuInput
              placeholder="you@example.com"
              value={email}
              onChangeText={handleEmailChange}
              keyboardType="email-address"
              autoCapitalize="none"
              accessibilityLabel="Registered email address"
            />

            {stage === 1 ? (
              <GradientPillButton
                title="Send 6-Digit Code"
                onPress={() => handleSendCode(false)}
                loading={sending}
                loadingLabel="Sending code..."
              />
            ) : null}

            {stage === 2 ? (
              <View style={styles.stageBox}>
                <Text style={styles.stageStepLabel}>Step 2 · Verify 6-Digit OTP</Text>

                {hasDevToken && !showManualCodeInput ? (
                  <View style={styles.verifiedBadge}>
                    <Ionicons name="shield-checkmark" size={16} color={COLORS.success} />
                    <Text style={styles.verifiedBadgeText}>Dev Reset Token Applied</Text>
                    <Pressable
                      onPress={() => {
                        setCode('');
                        setShowManualCodeInput(true);
                      }}
                      accessibilityRole="button"
                      accessibilityLabel="Enter reset code manually"
                      style={styles.inlineLinkBtn}
                    >
                      <Text style={styles.inlineLinkText}>Enter manually</Text>
                    </Pressable>
                  </View>
                ) : (
                  <NeuInput
                    placeholder="Enter 6-digit code"
                    value={code}
                    onChangeText={(txt) => setCode(txt.replace(/[^A-Za-z0-9]/g, '').slice(0, 12))}
                    keyboardType="number-pad"
                    accessibilityLabel="6-digit OTP code"
                  />
                )}

                <GradientPillButton
                  title="Verify OTP"
                  onPress={handleVerifyOtp}
                  loading={verifying}
                  loadingLabel="Verifying..."
                />

                <Pressable
                  onPress={() => handleSendCode(true)}
                  disabled={sending}
                  accessibilityRole="button"
                  accessibilityLabel="Resend 6-digit code"
                  style={styles.resendBtn}
                >
                  <Text style={styles.resendText}>
                    {sending ? 'Sending...' : "Didn't get the code? Resend"}
                  </Text>
                </Pressable>
              </View>
            ) : null}

            {stage === 3 ? (
              <View style={styles.stageBox}>
                <View style={styles.verifiedBadge}>
                  <Ionicons name="checkmark-circle" size={18} color={COLORS.success} />
                  <Text style={styles.verifiedBadgeText}>OTP Verified</Text>
                </View>

                <Text style={styles.label}>New Password</Text>
                <NeuInput
                  placeholder="Min 8 characters"
                  value={newPassword}
                  onChangeText={setNewPassword}
                  secureTextEntry
                  accessibilityLabel="New Password"
                />

                <Text style={styles.label}>Confirm Password</Text>
                <NeuInput
                  placeholder="Re-enter new password"
                  value={confirmPassword}
                  onChangeText={setConfirmPassword}
                  secureTextEntry
                  accessibilityLabel="Confirm Password"
                />

                <GradientPillButton
                  title="Update Password"
                  onPress={handleUpdatePassword}
                  loading={updating}
                  loadingLabel="Updating..."
                  style={{ marginTop: 4 }}
                />
              </View>
            ) : null}

            <Pressable
              style={styles.backButton}
              onPress={() => navigation.navigate('Login')}
              accessibilityRole="button"
              accessibilityLabel="Back to Sign In"
            >
              <Text style={styles.backButtonText}>Back to Sign In</Text>
            </Pressable>
          </FloatingCard>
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
  scrollInner: {
    flexGrow: 1,
    justifyContent: 'center',
    padding: SCREEN_PAD,
    width: '100%',
    maxWidth: 640,
    alignSelf: 'center',
  },
  topBar: {
    alignSelf: 'flex-start',
    marginBottom: 14,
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
  label: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  stageBox: {
    gap: 10,
    paddingTop: 6,
    borderTopWidth: 1,
    borderTopColor: 'rgba(15, 23, 42, 0.08)',
  },
  stageStepLabel: {
    fontSize: 12,
    fontWeight: '800',
    color: COLORS.coral,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  feedbackBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: RADII.sm,
  },
  feedbackOk: {
    backgroundColor: 'rgba(16, 185, 129, 0.12)',
  },
  feedbackError: {
    backgroundColor: 'rgba(239, 68, 68, 0.12)',
  },
  infoText: {
    flex: 1,
    fontSize: 13,
    color: COLORS.success,
    fontWeight: '600',
  },
  errorText: {
    flex: 1,
    fontSize: 13,
    color: COLORS.danger,
    fontWeight: '600',
  },
  verifiedBadge: {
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
  verifiedBadgeText: {
    flex: 1,
    fontSize: 13,
    fontWeight: '800',
    color: COLORS.success,
  },
  inlineLinkBtn: {
    minHeight: 36,
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
  inlineLinkText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.coral,
  },
  resendBtn: {
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  resendText: {
    color: COLORS.coral,
    fontSize: 13,
    fontWeight: '700',
  },
  backButton: {
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  backButtonText: {
    color: COLORS.textMuted,
    fontSize: 13,
    fontWeight: '600',
  },
});
