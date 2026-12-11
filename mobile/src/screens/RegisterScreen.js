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
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import { apiFetch } from '../config/api';
import { clearOnboardingProfile, setStoredToken } from '../utils/storage';
import { useFitForgeStore } from '../store/onboardingStore';
import {
  GradientPillButton,
  NeuCard,
  NeuCircleButton,
  NeuInput,
} from '../components/TactileUI';
import LegalModal from './LegalModal';
import { COLORS } from '../theme/tokens';

export default function RegisterScreen({ navigation }) {
  const insets = useSafeAreaInsets();
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [legalOpen, setLegalOpen] = useState(false);
  const updateDraft = useFitForgeStore((s) => s.updateDraft);

  const handleRegister = async () => {
    setErrorMessage('');
    if (!fullName.trim() || !email.trim() || password.length < 8) {
      setErrorMessage('Enter your name, valid email, and a password (min 8 characters).');
      return;
    }

    setLoading(true);
    try {
      const data = await apiFetch('/auth/register', {
        method: 'POST',
        body: JSON.stringify({
          fullName: fullName.trim(),
          email: email.trim(),
          password,
        }),
      });

      await setStoredToken('accessToken', data.accessToken);
      await setStoredToken('refreshToken', data.refreshToken);
      const userObj = data.user || {
        id: data.id,
        email: data.email,
        fullName: data.fullName,
      };
      await AsyncStorage.setItem('user', JSON.stringify(userObj));
      await clearOnboardingProfile();
      updateDraft({ fullName: userObj.fullName, email: userObj.email });

      navigation.replace('OnboardingStep1');
    } catch (err) {
      setErrorMessage(err.message || 'Registration failed');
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

          <NeuCard style={styles.card}>
            <Text style={styles.brand}>FitForge</Text>
            <Text style={styles.title}>Create Account</Text>

            {errorMessage ? <Text style={styles.errorText}>{errorMessage}</Text> : null}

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

            <Text style={styles.label}>Email</Text>
            <NeuInput
              placeholder="you@example.com"
              value={email}
              onChangeText={setEmail}
              keyboardType="email-address"
              autoCapitalize="none"
              accessibilityLabel="Email"
              style={styles.inputGap}
            />

            <Text style={styles.label}>Password</Text>
            <NeuInput
              placeholder="Minimum 8 characters"
              value={password}
              onChangeText={setPassword}
              secureTextEntry
              accessibilityLabel="Password"
              style={styles.inputGap}
            />

            <GradientPillButton
              title="Continue to Body Metrics"
              onPress={handleRegister}
              loading={loading}
              style={styles.submitBtn}
            />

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

            <Pressable
              style={styles.linkButton}
              onPress={() => navigation.navigate('Login')}
              accessibilityRole="button"
              accessibilityLabel="Already have an account? Sign In"
            >
              <Text style={styles.linkText}>Already have an account? Sign In</Text>
            </Pressable>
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
    maxWidth: 1440,
    alignSelf: 'center',
  },
  topBar: {
    alignSelf: 'flex-start',
    marginBottom: 16,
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
    flexShrink: 1,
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
    color: COLORS.coral,
    textDecorationLine: 'underline',
    textAlign: 'center',
  },
  errorText: {
    color: COLORS.danger,
    fontSize: 13,
    marginBottom: 12,
    fontWeight: '600',
  },
  linkButton: {
    minWidth: 48,
    minHeight: 48,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 4,
    paddingHorizontal: 10,
  },
  linkText: {
    color: COLORS.coral,
    fontSize: 14,
    fontWeight: '700',
    textAlign: 'center',
  },
});
