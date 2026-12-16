import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { apiFetch, ensureGuestSession } from '../config/api';
import { useNetworkBannerOffset } from '../components/NetworkBanner';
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

const COACH_CHIP_PREFS_KEY = 'fitforge_cached_coach_chip_prefs';
const PIPE_SEPARATOR_RE = /^\s*\|?(?:\s*:?-+:?\s*\|)+\s*:?-+:?\s*\|?\s*$/;

function normalizeInlineHtmlAndBreaks(raw) {
  if (!raw || typeof raw !== 'string') return '';
  return raw
    .replace(/\r\n/g, '\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<li\b[^>]*>/gi, '\n• ')
    .replace(/<\/?(?:p|div|tr|ul|ol|table|thead|tbody)\b[^>]*>/gi, '\n')
    .replace(/<\/?[a-zA-Z][^>]*>/g, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function renderInlineSegments(text, baseStyle) {
  const cleaned = String(text || '').replace(/`([^`]+)`/g, '$1');
  const parts = [];
  const boldRe = /\*\*([^*]+)\*\*/g;
  let lastIdx = 0;
  let match;
  let keyIdx = 0;

  while ((match = boldRe.exec(cleaned)) !== null) {
    if (match.index > lastIdx) {
      parts.push(
        <Text key={`t-${keyIdx++}`} style={baseStyle}>
          {cleaned.slice(lastIdx, match.index).replace(/\*\*/g, '')}
        </Text>
      );
    }
    parts.push(
      <Text key={`b-${keyIdx++}`} style={[baseStyle, styles.aiBold]}>
        {match[1]}
      </Text>
    );
    lastIdx = match.index + match[0].length;
  }

  if (lastIdx < cleaned.length) {
    parts.push(
      <Text key={`t-${keyIdx++}`} style={baseStyle}>
        {cleaned.slice(lastIdx).replace(/\*\*/g, '')}
      </Text>
    );
  }

  return parts.length > 0 ? parts : cleaned.replace(/\*\*/g, '');
}

function parsePipeCells(line) {
  const trimmed = line.trim();
  if (!trimmed.includes('|')) return null;
  if (!trimmed.startsWith('|') && (trimmed.match(/\|/g) || []).length < 2) return null;
  const rawCells = trimmed
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((c) => c.trim())
    .filter(Boolean);
  return rawCells.length > 0 ? rawCells : null;
}

function FormattedCoachMessage({ text }) {
  const normalized = useMemo(() => normalizeInlineHtmlAndBreaks(text), [text]);
  const lines = useMemo(() => normalized.split('\n'), [normalized]);

  const blocks = [];
  for (let i = 0; i < lines.length; i += 1) {
    const trimmed = lines[i].trim();
    if (!trimmed) {
      blocks.push(<View key={`sp-${i}`} style={styles.aiParagraphSpacer} />);
      continue;
    }

    if (PIPE_SEPARATOR_RE.test(trimmed)) {
      continue;
    }

    const pipeCells = parsePipeCells(trimmed);
    if (pipeCells) {
      const nextTrimmed = (lines[i + 1] || '').trim();
      const isTableHeader = PIPE_SEPARATOR_RE.test(nextTrimmed);
      if (isTableHeader) {
        blocks.push(
          <Text key={`th-${i}`} style={styles.aiTableHeader}>
            {pipeCells.map((c) => c.replace(/\*\*/g, '')).join(' · ')}
          </Text>
        );
      } else {
        const [lead, ...rest] = pipeCells;
        const formattedRow =
          rest.length > 0 ? `**${lead.replace(/\*\*/g, '')}** — ${rest.join(': ')}` : lead;
        blocks.push(
          <View key={`tr-${i}`} style={styles.aiBulletRow}>
            <Text style={styles.aiBulletDot}>•</Text>
            <Text style={[styles.aiText, styles.aiBulletBody]}>
              {renderInlineSegments(formattedRow, styles.aiText)}
            </Text>
          </View>
        );
      }
      continue;
    }

    const headingMatch = trimmed.match(/^#{1,4}\s+(.+)$/);
    if (headingMatch) {
      blocks.push(
        <Text key={`hd-${i}`} style={styles.aiHeading}>
          {renderInlineSegments(headingMatch[1], styles.aiHeading)}
        </Text>
      );
      continue;
    }

    const bulletMatch = trimmed.match(/^(?:[-*•]+)\s+(.+)$/);
    if (bulletMatch) {
      blocks.push(
        <View key={`bl-${i}`} style={styles.aiBulletRow}>
          <Text style={styles.aiBulletDot}>•</Text>
          <Text style={[styles.aiText, styles.aiBulletBody]}>
            {renderInlineSegments(bulletMatch[1], styles.aiText)}
          </Text>
        </View>
      );
      continue;
    }

    const numMatch = trimmed.match(/^(\d+[.)])\s+(.+)$/);
    if (numMatch) {
      blocks.push(
        <View key={`nm-${i}`} style={styles.aiBulletRow}>
          <Text style={styles.aiBulletDot}>{numMatch[1]}</Text>
          <Text style={[styles.aiText, styles.aiBulletBody]}>
            {renderInlineSegments(numMatch[2], styles.aiText)}
          </Text>
        </View>
      );
      continue;
    }

    blocks.push(
      <Text key={`tx-${i}`} style={styles.aiText}>
        {renderInlineSegments(trimmed, styles.aiText)}
      </Text>
    );
  }

  return <View style={styles.aiFormattedWrap}>{blocks}</View>;
}

function buildOfflineCoachFallback(plan, error) {
  const isAuthErr = error?.status === 401;
  if (isAuthErr) {
    return 'Please sign in or retry your session to chat with AI Coach.';
  }
  return `AI Coach is offline right now — reconnect to Wi-Fi and try again (${plan.goalLabel} · ${plan.dailyCalories} kcal, ${plan.proteinGrams}g protein target saved locally).`;
}

export default function AICoachScreen() {
  const insets = useSafeAreaInsets();
  const bannerOffset = useNetworkBannerOffset();
  const listRef = useRef(null);
  const [messages, setMessages] = useState([]);
  const [conversationId, setConversationId] = useState(null);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [legalOpen, setLegalOpen] = useState(false);
  const [dismissedChips, setDismissedChips] = useState([]);
  const [chipsHidden, setChipsHidden] = useState(false);

  useEffect(() => {
    let mounted = true;
    AsyncStorage.getItem(COACH_CHIP_PREFS_KEY)
      .then((raw) => {
        if (!mounted || !raw) return;
        try {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed?.dismissed)) {
            setDismissedChips(parsed.dismissed);
          }
          if (typeof parsed?.hidden === 'boolean') {
            setChipsHidden(parsed.hidden);
          }
        } catch {
          // Ignore malformed persisted chip preferences
        }
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, []);

  const visibleChips = useMemo(
    () => PROMPT_CHIPS.filter((chip) => !dismissedChips.includes(chip)),
    [dismissedChips]
  );

  const persistChipPrefs = (nextDismissed, nextHidden) => {
    setDismissedChips(nextDismissed);
    setChipsHidden(nextHidden);
    AsyncStorage.setItem(
      COACH_CHIP_PREFS_KEY,
      JSON.stringify({ dismissed: nextDismissed, hidden: nextHidden })
    ).catch(() => {});
  };

  const dismissSingleChip = (chip) => {
    const nextDismissed = dismissedChips.includes(chip)
      ? dismissedChips
      : [...dismissedChips, chip];
    const allGone = PROMPT_CHIPS.every((c) => nextDismissed.includes(c));
    persistChipPrefs(nextDismissed, allGone ? true : chipsHidden);
  };

  const dismissAllChips = () => {
    persistChipPrefs(dismissedChips, true);
  };

  const restoreAllChips = () => {
    persistChipPrefs([], false);
  };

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
          timeoutMs: 25000,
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
            timeoutMs: 25000,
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

      const replyText = (reply?.reply || reply?.assistantContent || '').trim();
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          text: replyText || buildOfflineCoachFallback(plan),
          type: 'ai',
        },
      ]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          text: buildOfflineCoachFallback(plan, err),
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
          {
            paddingTop: 10 + bannerOffset,
            paddingBottom: Math.max(insets.bottom + 100, 112),
          },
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
                  <FormattedCoachMessage text={msg.text} />
                </HeroFloatingCard>
              </View>
            )
          }
        />

        {!chipsHidden && visibleChips.length > 0 ? (
          <View style={styles.chipsSection}>
            <View style={styles.chipsHeaderRow}>
              <Text style={styles.chipsHeaderLabel}>Suggested prompts</Text>
              <Pressable
                onPress={dismissAllChips}
                accessibilityRole="button"
                accessibilityLabel="Dismiss all suggested questions"
                style={styles.chipsDismissAllBtn}
              >
                <Ionicons name="close" size={16} color={COLORS.textMuted} />
              </Pressable>
            </View>
            <View style={styles.chipsContainer}>
              {visibleChips.map((chip) => (
                <View key={chip} style={styles.chipWrap}>
                  <LinearGradient
                    colors={COLORS.gradient}
                    start={{ x: 0, y: 0.5 }}
                    end={{ x: 1, y: 0.5 }}
                    style={styles.chipGradient}
                  >
                    <Pressable
                      onPress={() => sendMessage(chip)}
                      accessibilityRole="button"
                      accessibilityLabel={`Ask AI Coach: ${chip}`}
                      style={styles.chipMainBtn}
                    >
                      <Text style={styles.chipText}>{chip}</Text>
                    </Pressable>
                    <Pressable
                      onPress={() => dismissSingleChip(chip)}
                      accessibilityRole="button"
                      accessibilityLabel={`Dismiss suggestion: ${chip}`}
                      style={styles.chipCloseBtn}
                    >
                      <Ionicons name="close" size={16} color={COLORS.textOnNavy} />
                    </Pressable>
                  </LinearGradient>
                </View>
              ))}
            </View>
          </View>
        ) : (
          <View style={styles.restoreChipsRow}>
            <Pressable
              onPress={restoreAllChips}
              accessibilityRole="button"
              accessibilityLabel="Show suggested questions"
              style={styles.restoreChipsBtn}
            >
              <Ionicons name="sparkles-outline" size={14} color={COLORS.coral} />
              <Text style={styles.restoreChipsText}>Suggestions</Text>
            </Pressable>
          </View>
        )}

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
  aiFormattedWrap: {
    gap: 4,
  },
  aiParagraphSpacer: {
    height: 4,
  },
  aiHeading: {
    color: COLORS.amber,
    fontSize: 15,
    fontWeight: '800',
    lineHeight: 21,
    marginTop: 4,
    marginBottom: 2,
  },
  aiTableHeader: {
    color: COLORS.amber,
    fontSize: 12,
    fontWeight: '700',
    lineHeight: 18,
    marginTop: 4,
  },
  aiBulletRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 6,
  },
  aiBulletDot: {
    color: COLORS.amber,
    fontSize: 14,
    fontWeight: '700',
    lineHeight: 20,
  },
  aiBulletBody: {
    flex: 1,
    minWidth: 0,
  },
  aiBold: {
    fontWeight: '800',
    color: COLORS.textOnNavy,
  },
  aiText: {
    color: COLORS.textOnNavy,
    fontSize: 14,
    lineHeight: 20,
  },
  chipsSection: {
    marginVertical: 6,
  },
  chipsHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 2,
  },
  chipsHeaderLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.textMuted,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  chipsDismissAllBtn: {
    minWidth: 48,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipsContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 4,
  },
  chipWrap: {
    borderRadius: RADII.pill,
    overflow: 'hidden',
    minWidth: 48,
    minHeight: 48,
  },
  chipGradient: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 48,
  },
  chipMainBtn: {
    paddingLeft: 14,
    paddingRight: 4,
    paddingVertical: 10,
    minHeight: 48,
    justifyContent: 'center',
  },
  chipCloseBtn: {
    minWidth: 48,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    paddingRight: 4,
  },
  chipText: {
    color: COLORS.textOnNavy,
    fontSize: 12,
    fontWeight: '700',
  },
  restoreChipsRow: {
    flexDirection: 'row',
    justifyContent: 'flex-start',
    marginVertical: 4,
  },
  restoreChipsBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 48,
    minWidth: 48,
    paddingHorizontal: 12,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.surfaceBorder,
  },
  restoreChipsText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.textSecondary,
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
});
