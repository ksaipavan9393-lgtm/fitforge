import React, { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useQueryClient } from '@tanstack/react-query';
import { Ionicons } from '@expo/vector-icons';
import { apiFetch, deleteAccount } from '../config/api';
import {
  clearAllSessionStorage,
  getAuthSession,
  getStoredToken,
} from '../utils/storage';
import { useFitForgeStore } from '../store/onboardingStore';
import { calculateNutritionPlan } from '../utils/nutritionCalc';
import {
  GradientPillButton,
  NeuCard,
  NeuCircleButton,
  NeuToggle,
} from '../components/TactileUI';
import LegalModal from './LegalModal';
import { COLORS, FLOATING_BORDER, GRID_GAP, RADII, SCREEN_PAD, SECTION_GAP, TABULAR_NUMS } from '../theme/tokens';

export default function ProfileScreen({ navigation }) {
  const insets = useSafeAreaInsets();
  const queryClient = useQueryClient();
  const [compactMetrics, setCompactMetrics] = useState(false);
  const [legalOpen, setLegalOpen] = useState(false);
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [deletingAccount, setDeletingAccount] = useState(false);
  const [deleteError, setDeleteError] = useState('');
  const [user, setUser] = useState({ fullName: 'FitForge Athlete', email: 'Not signed in' });

  const profile = useFitForgeStore((s) => s.profile);
  const draft = useFitForgeStore((s) => s.draft);
  const setProfileFromServer = useFitForgeStore((s) => s.setProfileFromServer);
  const resetSessionData = useFitForgeStore((s) => s.resetSessionData);

  const plan = useMemo(
    () => profile || calculateNutritionPlan(draft),
    [profile, draft]
  );

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const session = await getAuthSession();
        if (session?.user && mounted) {
          setUser(session.user);
        }
        const remote = await apiFetch('/profile');
        if (remote && remote.email && mounted) {
          setUser(remote);
          if (remote.onboardingCompleted || remote.heightCm) {
            await setProfileFromServer(remote);
          }
        }
      } catch {
        // Offline or unauthenticated keeps local fallback.
      }
    })();
    return () => {
      mounted = false;
    };
  }, [setProfileFromServer]);

  const handleEditGoals = () => {
    navigation.getParent()?.navigate('OnboardingStep1') ||
      navigation.navigate('OnboardingStep1');
  };

  const handleLogout = async () => {
    try {
      const [accessToken, refreshToken] = await Promise.all([
        getStoredToken('accessToken'),
        getStoredToken('refreshToken'),
      ]);
      if (refreshToken || accessToken) {
        await apiFetch('/auth/logout', {
          method: 'POST',
          body: JSON.stringify({
            accessToken: accessToken || '',
            refreshToken: refreshToken || '',
          }),
        });
      }
    } catch {
      // Proceed cleanly even if server is unreachable.
    }
    await clearAllSessionStorage();
    resetSessionData();
    queryClient.clear();
    navigation.reset({
      index: 0,
      routes: [{ name: 'Login' }],
    });
  };

  const handleOpenDeleteModal = () => {
    setDeleteError('');
    setDeleteModalOpen(true);
  };

  const handleConfirmDeleteAccount = async () => {
    if (deletingAccount) return;
    setDeleteError('');
    setDeletingAccount(true);
    try {
      const token = await getStoredToken('accessToken');
      if (token) {
        try {
          await deleteAccount();
        } catch (err) {
          if (err?.status !== 401) {
            setDeleteError(err?.message || 'Unable to delete account right now. Please try again.');
            return;
          }
        }
      }

      await clearAllSessionStorage();
      resetSessionData();
      queryClient.clear();
      setDeleteModalOpen(false);
      navigation.reset({
        index: 0,
        routes: [{ name: 'Welcome' }],
      });
    } finally {
      setDeletingAccount(false);
    }
  };

  const initial = (user?.fullName || user?.email || 'F').charAt(0).toUpperCase();
  const isSignedIn = Boolean(user?.email && user.email !== 'Not signed in');

  return (
    <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
      <ScrollView
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: Math.max(insets.bottom + 32, 48) },
        ]}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.topHeader}>
          {navigation.canGoBack() ? (
            <NeuCircleButton
              onPress={() => navigation.goBack()}
              accessibilityLabel="Back"
              icon={<Ionicons name="chevron-back" size={20} color={COLORS.textPrimary} />}
            />
          ) : null}
          <Text style={styles.pageTitle}>Profile &amp; Goals</Text>
        </View>

        <NeuCard style={styles.headerCard}>
          <View style={styles.profileRow}>
            <View style={styles.avatar}>
              <Text style={styles.avatarText}>{initial}</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.name}>{user?.fullName || 'FitForge Athlete'}</Text>
              <Text style={styles.email}>{user?.email || 'Not signed in'}</Text>
            </View>
          </View>

          <GradientPillButton
            title="Edit Goals & Metrics"
            onPress={handleEditGoals}
          />
        </NeuCard>

        <NeuCard variant="navy" style={styles.metricsCard}>
          <Text style={styles.navyEyebrow}>Body &amp; Nutrition Targets</Text>
          <View style={styles.metricsGrid}>
            <View style={styles.metricCell}>
              <Text style={styles.metricLabel}>Height</Text>
              <Text style={styles.metricValue}>{plan.heightCm} cm</Text>
            </View>
            <View style={styles.metricCell}>
              <Text style={styles.metricLabel}>Weight / Target</Text>
              <Text style={styles.metricValue}>
                {plan.weightKg} → {plan.targetWeightKg} kg
              </Text>
            </View>
            <View style={styles.metricCell}>
              <Text style={styles.metricLabel}>Goal</Text>
              <Text style={styles.metricValue}>{plan.goalLabel}</Text>
            </View>
            <View style={styles.metricCell}>
              <Text style={styles.metricLabel}>Activeness</Text>
              <Text style={styles.metricValue}>{plan.activityLabel}</Text>
            </View>
          </View>

          <View style={styles.dashedDivider} />

          <View style={styles.calcGrid}>
            <View style={styles.calcItem}>
              <Text style={styles.calcVal}>{plan.bmi}</Text>
              <Text style={styles.calcLabel}>BMI</Text>
            </View>
            <View style={styles.calcItem}>
              <Text style={styles.calcVal}>{plan.bmr}</Text>
              <Text style={styles.calcLabel}>BMR</Text>
            </View>
            <View style={styles.calcItem}>
              <Text style={styles.calcVal}>{plan.tdee}</Text>
              <Text style={styles.calcLabel}>TDEE</Text>
            </View>
            <View style={styles.calcItem}>
              <Text style={[styles.calcVal, { color: COLORS.coral }]}>
                {plan.dailyCalories}
              </Text>
              <Text style={styles.calcLabel}>kcal</Text>
            </View>
          </View>

          {!compactMetrics ? (
            <View style={styles.macroSummaryRow}>
              <Text style={styles.macroText}>Protein: {plan.proteinGrams}g</Text>
              <Text style={styles.macroText}>Carbs: {plan.carbsGrams}g</Text>
              <Text style={styles.macroText}>Fat: {plan.fatGrams}g</Text>
            </View>
          ) : null}
        </NeuCard>

        <NeuCard style={styles.prefsCard}>
          <Text style={styles.sectionTitle}>Preferences &amp; Notes</Text>
          <View style={styles.chipsWrap}>
            {(plan.preferences || []).map((chip) => (
              <View key={chip} style={styles.prefChip}>
                <Text style={styles.prefChipText}>{chip}</Text>
              </View>
            ))}
          </View>
          <Text style={styles.notesText}>
            {plan.notes?.trim()
              ? plan.notes
              : 'No dietary exclusions or injury notes added yet.'}
          </Text>

          <View style={styles.toggleRow}>
            <Text style={styles.toggleLabel}>Compact Macro View</Text>
            <NeuToggle
              value={compactMetrics}
              onValueChange={setCompactMetrics}
              accessibilityLabel="Toggle compact macro view"
            />
          </View>
        </NeuCard>

        <Pressable
          style={[styles.legalBtn, FLOATING_BORDER]}
          onPress={() => setLegalOpen(true)}
          accessibilityRole="button"
          accessibilityLabel="Open Privacy Policy and Terms of Use"
        >
          <View style={styles.legalBtnLeft}>
            <Ionicons name="document-text-outline" size={18} color={COLORS.coral} />
            <Text style={styles.legalBtnText}>Privacy Policy &amp; Terms of Use</Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color={COLORS.textMuted} />
        </Pressable>

        <Pressable
          style={styles.logoutBtn}
          onPress={handleLogout}
          accessibilityRole="button"
          accessibilityLabel={isSignedIn ? 'Log Out' : 'Sign In'}
        >
          <Ionicons
            name={isSignedIn ? 'log-out-outline' : 'log-in-outline'}
            size={18}
            color={COLORS.coral}
          />
          <Text style={styles.logoutText}>{isSignedIn ? 'Log Out' : 'Sign In'}</Text>
        </Pressable>

        <Pressable
          style={styles.deleteAccountBtn}
          onPress={handleOpenDeleteModal}
          accessibilityRole="button"
          accessibilityLabel="Delete Account and All Data"
        >
          <Ionicons name="trash-outline" size={17} color={COLORS.danger} />
          <Text style={styles.deleteAccountText}>Delete Account &amp; All Data</Text>
        </Pressable>
      </ScrollView>

      <LegalModal visible={legalOpen} onClose={() => setLegalOpen(false)} />

      <Modal
        visible={deleteModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => {
          if (!deletingAccount) setDeleteModalOpen(false);
        }}
      >
        <Pressable
          style={styles.modalBackdrop}
          onPress={() => {
            if (!deletingAccount) setDeleteModalOpen(false);
          }}
        >
          <Pressable onPress={() => {}} style={styles.modalWrap}>
            <NeuCard style={styles.deleteModalCard}>
              <View style={styles.deleteModalHeader}>
                <View style={styles.deleteWarningBadge}>
                  <Ionicons name="warning-outline" size={20} color={COLORS.danger} />
                </View>
                <Text style={styles.deleteModalTitle}>Delete Account &amp; All Data</Text>
              </View>
              <Text style={styles.deleteModalBody}>
                This permanently deletes your profile, workouts, food logs, and AI history. This cannot be undone.
              </Text>
              {deleteError ? <Text style={styles.deleteErrorText}>{deleteError}</Text> : null}
              <View style={styles.deleteModalActions}>
                <Pressable
                  onPress={() => setDeleteModalOpen(false)}
                  disabled={deletingAccount}
                  accessibilityRole="button"
                  accessibilityLabel="Cancel account deletion"
                  style={[styles.modalCancelBtn, FLOATING_BORDER]}
                >
                  <Text style={styles.modalCancelText}>Cancel</Text>
                </Pressable>
                <Pressable
                  onPress={handleConfirmDeleteAccount}
                  disabled={deletingAccount}
                  accessibilityRole="button"
                  accessibilityLabel="Confirm permanent account deletion"
                  style={[styles.modalConfirmDeleteBtn, deletingAccount && { opacity: 0.6 }]}
                >
                  {deletingAccount ? (
                    <ActivityIndicator color={COLORS.textOnNavy} />
                  ) : (
                    <Text style={styles.modalConfirmDeleteText}>Delete Forever</Text>
                  )}
                </Pressable>
              </View>
            </NeuCard>
          </Pressable>
        </Pressable>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.canvas,
  },
  scrollContent: {
    padding: SCREEN_PAD,
    paddingBottom: 40,
    gap: SECTION_GAP,
    width: '100%',
    maxWidth: 1440,
    alignSelf: 'center',
  },
  topHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: GRID_GAP,
  },
  pageTitle: {
    fontSize: 26,
    fontWeight: '800',
    color: COLORS.textPrimary,
  },
  headerCard: {
    gap: 16,
  },
  profileRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  avatar: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: COLORS.navy,
    justifyContent: 'center',
    alignItems: 'center',
  },
  avatarText: {
    fontSize: 22,
    fontWeight: '800',
    color: COLORS.textOnNavy,
  },
  name: {
    fontSize: 18,
    fontWeight: '800',
    color: COLORS.textPrimary,
  },
  email: {
    fontSize: 13,
    color: COLORS.textMuted,
    marginTop: 2,
  },
  metricsCard: {
    gap: 14,
  },
  navyEyebrow: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.amber,
  },
  metricsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  metricCell: {
    flexBasis: '47%',
    flexGrow: 1,
    minWidth: 130,
    backgroundColor: COLORS.navySecondary,
    borderRadius: RADII.sm,
    padding: 12,
  },
  metricLabel: {
    fontSize: 11,
    color: COLORS.textMutedOnNavy,
    marginBottom: 3,
  },
  metricValue: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.textOnNavy,
    ...TABULAR_NUMS,
  },
  dashedDivider: {
    borderBottomWidth: 1,
    borderStyle: 'dashed',
    borderColor: COLORS.navyDashed,
  },
  calcGrid: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  calcItem: {
    alignItems: 'center',
    flex: 1,
  },
  calcVal: {
    fontSize: 18,
    fontWeight: '800',
    color: COLORS.textOnNavy,
    ...TABULAR_NUMS,
  },
  calcLabel: {
    fontSize: 11,
    color: COLORS.textMutedOnNavy,
    marginTop: 2,
  },
  macroSummaryRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: 8,
    backgroundColor: COLORS.navySecondary,
    borderRadius: RADII.sm,
    paddingVertical: 10,
    paddingHorizontal: 12,
  },
  macroText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.amber,
    ...TABULAR_NUMS,
  },
  prefsCard: {
    gap: 12,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  chipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  prefChip: {
    backgroundColor: COLORS.recessed,
    borderRadius: RADII.pill,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  prefChipText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  notesText: {
    fontSize: 13,
    color: COLORS.textMuted,
    lineHeight: 19,
  },
  toggleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 12,
    minHeight: 48,
  },
  toggleLabel: {
    flex: 1,
    minWidth: 0,
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  legalBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    backgroundColor: COLORS.surface,
    borderRadius: RADII.pill,
    minHeight: 48,
    paddingVertical: 12,
    paddingHorizontal: 18,
  },
  legalBtnLeft: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  legalBtnText: {
    flexShrink: 1,
    color: COLORS.textPrimary,
    fontSize: 14,
    fontWeight: '700',
  },
  logoutBtn: {
    flexDirection: 'row',
    gap: 8,
    backgroundColor: COLORS.navy,
    borderRadius: RADII.pill,
    minHeight: 48,
    paddingVertical: 12,
    paddingHorizontal: 18,
    justifyContent: 'center',
    alignItems: 'center',
  },
  logoutText: {
    color: COLORS.coral,
    fontSize: 15,
    fontWeight: '700',
    textAlign: 'center',
  },
  deleteAccountBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: 'rgba(225, 29, 72, 0.08)',
    borderWidth: 1,
    borderColor: 'rgba(225, 29, 72, 0.25)',
    borderRadius: RADII.pill,
    minHeight: 48,
    paddingVertical: 12,
    paddingHorizontal: 18,
  },
  deleteAccountText: {
    color: COLORS.danger,
    fontSize: 14,
    fontWeight: '700',
    textAlign: 'center',
    flexShrink: 1,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.5)',
    justifyContent: 'center',
    padding: SCREEN_PAD,
  },
  modalWrap: {
    width: '100%',
    maxWidth: 520,
    alignSelf: 'center',
  },
  deleteModalCard: {
    gap: 14,
    padding: 20,
  },
  deleteModalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  deleteWarningBadge: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(225, 29, 72, 0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  deleteModalTitle: {
    flex: 1,
    minWidth: 0,
    fontSize: 17,
    fontWeight: '800',
    color: COLORS.textPrimary,
  },
  deleteModalBody: {
    fontSize: 13,
    lineHeight: 20,
    color: COLORS.textMuted,
  },
  deleteErrorText: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.danger,
  },
  deleteModalActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginTop: 4,
  },
  modalCancelBtn: {
    flex: 1,
    minWidth: 110,
    minHeight: 48,
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.inset,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalCancelText: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  modalConfirmDeleteBtn: {
    flex: 1,
    minWidth: 130,
    minHeight: 48,
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.danger,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalConfirmDeleteText: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.textOnNavy,
    textAlign: 'center',
  },
});
