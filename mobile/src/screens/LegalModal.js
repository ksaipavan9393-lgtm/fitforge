import React from 'react';
import {
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import {
  FloatingCard,
  GradientPillButton,
  HeroFloatingCard,
  NeuCircleButton,
} from '../components/TactileUI';
import {
  COLORS,
  GRID_GAP,
  RADII,
  SCREEN_PAD,
  SECTION_GAP,
} from '../theme/tokens';

const LEGAL_SECTIONS = [
  {
    id: 'storage',
    icon: 'server-outline',
    title: 'Data We Collect & Store (DPDP & Play Data Safety)',
    body:
      'FitForge collects and stores only what is needed to run your fitness tracker: email/account identifiers, guest device ID (if exploring without signing up), body metrics (age, gender, height, weight, targets), workout splits and sets, food and water logs, step counts, and AI Coach history. Data is synced to SQLite on our API server and cached locally in AsyncStorage and Expo SecureStore for offline resilience.',
  },
  {
    id: 'ai',
    icon: 'sparkles-outline',
    title: 'Third-Party AI & Nutrition Lookup (NVIDIA NIM & Open Food Facts)',
    body:
      'When you use AI Coach, your chat prompt and fitness summary are transmitted to NVIDIA NIM (or our configured LLM provider) solely to generate coaching guidance. When you use Snap Meal photo analysis, uploaded meal photos and food hints may be transmitted to NVIDIA NIM vision inference to estimate dish names and household portions; we do not permanently store raw meal photo bytes on the server. When you scan a barcode or search external foods, product codes/terms may be queried against Open Food Facts. FitForge never sells your personal data or shares it for third-party advertising.',
  },
  {
    id: 'medical',
    icon: 'medkit-outline',
    title: 'Non-Medical Fitness & Nutrition Disclaimer',
    body:
      'FitForge provides general fitness, workout tracking, and nutrition estimation tools for informational purposes only. It is not a medical device and does not provide medical advice, diagnosis, or treatment. Consult a qualified physician or registered dietitian before starting a new exercise or nutrition program, especially if you have pre-existing conditions or injuries.',
  },
  {
    id: 'deletion',
    icon: 'trash-outline',
    title: 'Consent, Withdrawal & Permanent Deletion Rights (India DPDP Act)',
    body:
      'You may review these terms before creating an account, withdraw consent by stopping AI/camera features, or permanently delete your account and all associated server SQLite records and local AsyncStorage/SecureStore tokens at any time from Profile & Goals using "Delete Account & All Data". Deletion is immediate, cascading across all user tables, and irreversible.',
  },
];

export default function LegalModal({ visible, onClose }) {
  return (
    <Modal
      visible={visible}
      animationType="slide"
      onRequestClose={onClose}
    >
      <SafeAreaView style={styles.container}>
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.headerRow}>
            <View style={styles.headerTextWrap}>
              <Text style={styles.eyebrow}>FITFORGE COMPLIANCE</Text>
              <Text style={styles.title}>Privacy Policy &amp; Terms of Use</Text>
            </View>
            <NeuCircleButton
              onPress={onClose}
              accessibilityLabel="Close Privacy Policy and Terms"
              icon={<Ionicons name="close" size={20} color={COLORS.coral} />}
            />
          </View>

          <HeroFloatingCard style={styles.summaryCard}>
            <View style={styles.summaryBadgeRow}>
              <Ionicons name="shield-checkmark-outline" size={18} color={COLORS.amber} />
              <Text style={styles.summaryBadge}>Your Data, Your Control</Text>
            </View>
            <Text style={styles.summaryCopy}>
              FitForge collects only what is needed to power your training logs, nutrition diary, step goals, and AI Coach sessions. You can permanently purge all data in one tap.
            </Text>
          </HeroFloatingCard>

          {LEGAL_SECTIONS.map((section) => (
            <FloatingCard key={section.id} style={styles.sectionCard}>
              <View style={styles.sectionHeader}>
                <View style={styles.iconBox}>
                  <Ionicons name={section.icon} size={18} color={COLORS.coral} />
                </View>
                <Text style={styles.sectionTitle}>{section.title}</Text>
              </View>
              <Text style={styles.sectionBody}>{section.body}</Text>
            </FloatingCard>
          ))}

          <GradientPillButton
            title="Got It"
            onPress={onClose}
            accessibilityLabel="Close Privacy Policy and Terms of Use"
            style={styles.closeBtn}
          />
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.canvas,
  },
  scrollContent: {
    padding: SCREEN_PAD,
    paddingBottom: 36,
    gap: SECTION_GAP,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: GRID_GAP,
  },
  headerTextWrap: {
    flex: 1,
    minWidth: 0,
  },
  eyebrow: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.coral,
    letterSpacing: 0.6,
  },
  title: {
    fontSize: 22,
    fontWeight: '800',
    color: COLORS.textPrimary,
    marginTop: 2,
  },
  summaryCard: {
    gap: 8,
  },
  summaryBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  summaryBadge: {
    fontSize: 14,
    fontWeight: '800',
    color: COLORS.amber,
    flexShrink: 1,
  },
  summaryCopy: {
    fontSize: 13,
    lineHeight: 19,
    color: COLORS.textOnNavy,
  },
  sectionCard: {
    gap: 10,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  iconBox: {
    width: 34,
    height: 34,
    borderRadius: RADII.sm,
    backgroundColor: COLORS.inset,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sectionTitle: {
    flex: 1,
    minWidth: 0,
    fontSize: 15,
    fontWeight: '800',
    color: COLORS.textPrimary,
  },
  sectionBody: {
    fontSize: 13,
    lineHeight: 20,
    color: COLORS.textMuted,
  },
  closeBtn: {
    marginTop: 4,
  },
});
