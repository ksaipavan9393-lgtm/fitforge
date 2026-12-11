import React, { useMemo, useRef, useState } from 'react';
import {
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { apiFetch, ensureGuestSession } from '../config/api';
import {
  FadeSlideSection,
  FloatingCard,
  HeroFloatingCard,
  NeuCircleButton,
  NeuInput,
} from '../components/TactileUI';
import { TypingSkeleton } from '../components/SkeletonLoader';
import { useFitForgeStore } from '../store/onboardingStore';
import { calculateNutritionPlan } from '../utils/nutritionCalc';
import LegalModal from './LegalModal';
import { COLORS, RADII, SCREEN_PAD } from '../theme/tokens';

const PROMPT_CHIPS = [
  'Adjust my 5-day split',
  'Hit my 180g protein without soya',
  'Review my progressive overload',
  'High-protein Indian meal plan',
];

function buildOfflineCoachReply(text, plan) {
  const q = text.toLowerCase();
  if (/\b(overload|progress|pr|plateau|bench|squat|row)\b/i.test(q)) {
    return 'Progressive Overload Guide:\n1. Keep working weight steady until your top set hits 12 clean reps with 1-2 RIR.\n2. Next session, add +2.5 kg on compounds (+1.25 kg on isolations) and rebuild from 8 reps.';
  }
  if (/\b(split|5-day|workout|schedule|chest|back|legs?)\b/i.test(q)) {
    return `Your ${plan.goalLabel} 5-Day Hybrid Split:\n• Mon: Pull | Tue: Push | Wed: Legs & Core | Thu: Rest (9,000 steps) | Fri: Chest & Back | Sat: Arms & Shoulders.`;
  }
  if (/\b(protein|soya|indian|meal|diet|food|eat|chicken|paneer)\b/i.test(q)) {
    return `Target ${plan.proteinGrams}g protein inside ${plan.dailyCalories} kcal (soya-free Indian staples): Chicken Breast (31g/100g), Eggs + Egg Whites, Low-Fat Paneer (22g/100g), Whey Isolate, Greek Yogurt/Curd, and Moong/Toor Dal.`;
  }
  if (/\b(step|steps|cardio|recovery|sleep|rest)\b/i.test(q)) {
    return 'Recovery & NEAT Plan: Aim for 9,000 daily steps, 7.5-8.5 hours of sleep, and keep Thursday/Sunday free of heavy axial loading.';
  }
  return `For your ${plan.goalLabel} plan (${plan.dailyCalories} kcal, ${plan.proteinGrams}g P / ${plan.carbsGrams}g C / ${plan.fatGrams}g F), ask me about your 5-day split, progressive overload jumps, or soya-free Indian meals.`;
}

export default function AICoachScreen() {
  const insets = useSafeAreaInsets();
  const listRef = useRef(null);
  const [messages, setMessages] = useState([]);
  const [conversationId, setConversationId] = useState(null);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [legalOpen, setLegalOpen] = useState(false);

  const profile = useFitForgeStore((s) => s.profile);
  const draft = useFitForgeStore((s) => s.draft);
  const plan = useMemo(
    () => profile || calculateNutritionPlan(draft),
    [profile, draft]
  );

  const sendMessage = async (overrideText) => {
    const text = (typeof overrideText === 'string' ? overrideText : input).trim();
    if (!text || isLoading) return;

    setMessages((prev) => [...prev, { id: `u-${Date.now()}`, text, type: 'user' }]);
    if (typeof overrideText !== 'string') {
      setInput('');
    }
    setIsLoading(true);

    try {
      await ensureGuestSession();
      let reply;
      try {
        reply = await apiFetch('/ai/chat', {
          method: 'POST',
          body: JSON.stringify({
            conversationId,
            message: text,
          }),
        });
      } catch (innerErr) {
        if (innerErr?.status === 404 && conversationId) {
          setConversationId(null);
          reply = await apiFetch('/ai/chat', {
            method: 'POST',
            body: JSON.stringify({
              conversationId: null,
              message: text,
            }),
          });
        } else {
          throw innerErr;
        }
      }

      if (reply?.conversationId) {
        setConversationId(reply.conversationId);
      }

      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          text:
            reply?.reply ||
            reply?.assistantContent ||
            buildOfflineCoachReply(text, plan),
          type: 'ai',
        },
      ]);
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          text: buildOfflineCoachReply(text, plan),
          type: 'ai',
        },
      ]);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={[
          styles.inner,
          { paddingBottom: Math.max(insets.bottom + 100, 112) },
        ]}
      >
        <FadeSlideSection style={styles.header}>
          <View style={styles.headerTextWrap}>
            <Text style={styles.title}>AI Coach</Text>
            <Text style={styles.subtitle}>
              Tailored to {plan.goalLabel} · {plan.dailyCalories} kcal
            </Text>
          </View>
          <NeuCircleButton
            onPress={() => {
              setMessages([]);
              setConversationId(null);
            }}
            accessibilityLabel="Reset conversation"
            icon={<Ionicons name="refresh" size={18} color={COLORS.coral} />}
          />
        </FadeSlideSection>

        <Pressable
          onPress={() => setLegalOpen(true)}
          accessibilityRole="button"
          accessibilityLabel="Read fitness and nutrition non-medical disclaimer"
          style={styles.disclaimerBanner}
        >
          <Ionicons name="information-circle-outline" size={14} color={COLORS.textMuted} />
          <Text style={styles.disclaimerText}>
            General fitness &amp; nutrition guidance only — not medical advice.
          </Text>
        </Pressable>

        <FlatList
          ref={listRef}
          style={styles.messages}
          contentContainerStyle={styles.messagesContent}
          keyboardShouldPersistTaps="handled"
          onContentSizeChange={() => listRef.current?.scrollToEnd({ animated: true })}
          data={messages}
          keyExtractor={(item) => item.id}
          ListEmptyComponent={
            <HeroFloatingCard style={styles.emptyCard}>
              <Text style={styles.emptyTitle}>FitForge AI Coach</Text>
              <Text style={styles.emptyText}>
                Ask about your 5-day split, progressive overload jumps, or soya-free high-protein Indian meals.
              </Text>
            </HeroFloatingCard>
          }
          ListFooterComponent={isLoading ? <TypingSkeleton /> : null}
          renderItem={({ item: msg }) =>
            msg.type === 'user' ? (
              <FloatingCard style={styles.userBubble}>
                <Text style={styles.userText}>{msg.text}</Text>
              </FloatingCard>
            ) : (
              <View style={styles.aiBubbleOuter}>
                <HeroFloatingCard style={styles.aiCard}>
                  <Text style={styles.aiText}>{msg.text}</Text>
                </HeroFloatingCard>
              </View>
            )
          }
        />

        <View style={styles.chipsContainer}>
          {PROMPT_CHIPS.map((chip) => (
            <Pressable
              key={chip}
              onPress={() => sendMessage(chip)}
              accessibilityRole="button"
              accessibilityLabel={`Ask AI Coach: ${chip}`}
              style={styles.chipWrap}
            >
              <LinearGradient
                colors={COLORS.gradient}
                start={{ x: 0, y: 0.5 }}
                end={{ x: 1, y: 0.5 }}
                style={styles.chipGradient}
              >
                <Text style={styles.chipText}>{chip}</Text>
              </LinearGradient>
            </Pressable>
          ))}
        </View>

        <View style={styles.inputRow}>
          <NeuInput
            value={input}
            onChangeText={setInput}
            placeholder="Ask your AI coach..."
            accessibilityLabel="Message AI Coach"
            style={{ flex: 1 }}
            editable={!isLoading}
          />
          <NeuCircleButton
            variant="gradient"
            disabled={!input.trim() || isLoading}
            onPress={() => sendMessage()}
            accessibilityLabel="Send message"
            icon={<Ionicons name="send" size={18} color={COLORS.textOnNavy} />}
          />
        </View>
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
    flex: 1,
    paddingHorizontal: SCREEN_PAD,
    paddingTop: 10,
    paddingBottom: 100,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 10,
    marginBottom: 6,
  },
  headerTextWrap: {
    flex: 1,
    minWidth: 0,
  },
  disclaimerBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 6,
    minHeight: 48,
    paddingVertical: 6,
  },
  disclaimerText: {
    flex: 1,
    minWidth: 0,
    fontSize: 11,
    lineHeight: 15,
    color: COLORS.textMuted,
  },
  title: {
    fontSize: 28,
    fontWeight: '800',
    color: COLORS.textPrimary,
  },
  subtitle: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.coral,
    marginTop: 2,
  },
  messages: {
    flex: 1,
  },
  messagesContent: {
    gap: 10,
    paddingBottom: 12,
  },
  emptyCard: {
    gap: 6,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: COLORS.amber,
  },
  emptyText: {
    color: COLORS.textMutedOnNavy,
    fontSize: 13,
    lineHeight: 19,
  },
  userBubble: {
    alignSelf: 'flex-end',
    maxWidth: '82%',
    paddingVertical: 12,
    paddingHorizontal: 16,
  },
  userText: {
    color: COLORS.textPrimary,
    fontSize: 14,
    fontWeight: '600',
    lineHeight: 20,
  },
  aiBubbleOuter: {
    alignSelf: 'flex-start',
    maxWidth: '88%',
    borderRadius: RADII.xl,
    overflow: 'hidden',
    backgroundColor: COLORS.navy,
  },
  aiCard: {
    paddingVertical: 14,
    paddingHorizontal: 16,
  },
  aiText: {
    color: COLORS.textOnNavy,
    fontSize: 14,
    lineHeight: 20,
  },
  chipsContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginVertical: 10,
  },
  chipWrap: {
    borderRadius: RADII.pill,
    overflow: 'hidden',
    minWidth: 48,
    minHeight: 48,
  },
  chipGradient: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    minHeight: 48,
    justifyContent: 'center',
  },
  chipText: {
    color: COLORS.textOnNavy,
    fontSize: 12,
    fontWeight: '700',
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
});
