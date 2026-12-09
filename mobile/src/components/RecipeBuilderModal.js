import React, { useEffect, useMemo, useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { apiFetch } from '../config/api';
import { getLocalDateKey } from '../utils/dateUtils';
import { OFFLINE_INDIAN_FOODS } from '../utils/offlineFoods';
import {
  FloatingCard,
  GradientPillButton,
  HeroFloatingCard,
  InsetRow,
  NeuCircleButton,
  NeuInput,
  NeuToggle,
} from './TactileUI';
import {
  COLORS,
  FLOATING_BORDER,
  GRID_GAP,
  RADII,
  SCREEN_PAD,
  SECTION_GAP,
  TABULAR_NUMS,
} from '../theme/tokens';

const MEALS = ['Breakfast', 'Lunch', 'Dinner', 'Snacks'];
const INGREDIENT_PRESETS = [
  { label: '1 Tbsp 14g', grams: 14 },
  { label: '1 Roti 35g', grams: 35 },
  { label: '1 Egg 50g', grams: 50 },
  { label: '1 Katori 150g', grams: 150 },
  { label: '100g', grams: 100 },
  { label: '200g', grams: 200 },
];

export default function RecipeBuilderModal({
  visible,
  onClose,
  foods = [],
  defaultMeal = 'Lunch',
  date = getLocalDateKey(),
  onSaved,
}) {
  const [name, setName] = useState('');
  const [servings, setServings] = useState(1);
  const [search, setSearch] = useState('');
  const [remoteMatches, setRemoteMatches] = useState([]);
  const [ingredients, setIngredients] = useState([]);
  const [logImmediately, setLogImmediately] = useState(true);
  const [mealName, setMealName] = useState(defaultMeal || 'Lunch');
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (visible) {
      setMealName(defaultMeal || 'Lunch');
      setErrorMsg('');
    }
  }, [visible, defaultMeal]);

  useEffect(() => {
    const q = search.trim();
    if (q.length < 3) {
      setRemoteMatches([]);
      return undefined;
    }
    const timer = setTimeout(async () => {
      try {
        const res = await apiFetch(`/foods?q=${encodeURIComponent(q)}`);
        if (Array.isArray(res)) setRemoteMatches(res);
      } catch {
        // Offline fallback keeps local matches.
      }
    }, 300);
    return () => clearTimeout(timer);
  }, [search]);

  const filteredFoods = useMemo(() => {
    const q = search.trim().toLowerCase();
    const baseList = foods.length > 0 ? foods : OFFLINE_INDIAN_FOODS;
    if (!q) return baseList.slice(0, 20);
    const localHits = baseList.filter(
      (f) =>
        (f.name || '').toLowerCase().includes(q) ||
        (f.category || '').toLowerCase().includes(q)
    );
    const merged = [...localHits];
    const seen = new Set(localHits.map((x) => (x.name || '').toLowerCase()));
    [...remoteMatches, ...OFFLINE_INDIAN_FOODS].forEach((rm) => {
      const key = (rm.name || '').toLowerCase();
      if (!seen.has(key) && (key.includes(q) || (rm.category || '').toLowerCase().includes(q))) {
        seen.add(key);
        merged.push(rm);
      }
    });
    return merged.slice(0, 24);
  }, [foods, remoteMatches, search]);

  const macroSummary = useMemo(() => {
    const totals = ingredients.reduce(
      (acc, ing) => {
        const factor = (ing.grams || 0) / 100;
        return {
          calories: acc.calories + (ing.caloriesPer100g || 0) * factor,
          protein: acc.protein + (ing.proteinPer100g || 0) * factor,
          carbs: acc.carbs + (ing.carbsPer100g || 0) * factor,
          fat: acc.fat + (ing.fatPer100g || 0) * factor,
        };
      },
      { calories: 0, protein: 0, carbs: 0, fat: 0 }
    );

    const divisor = Math.max(1, servings);
    return {
      totalCalories: Math.round(totals.calories),
      perServingCalories: Math.round(totals.calories / divisor),
      perServingProtein: Math.round(totals.protein / divisor),
      perServingCarbs: Math.round(totals.carbs / divisor),
      perServingFat: Math.round(totals.fat / divisor),
    };
  }, [ingredients, servings]);

  const handleAddIngredient = (food) => {
    setErrorMsg('');
    const key = food.isExternal ? `ext-${food.name}` : `id-${food.id}`;
    setIngredients((prev) => {
      const existing = prev.find((item) => item.localKey === key);
      if (existing) {
        return prev.map((item) =>
          item.localKey === key ? { ...item, grams: item.grams + 25 } : item
        );
      }
      return [
        ...prev,
        {
          localKey: key,
          foodItemId: food.isExternal ? 0 : food.id,
          externalFood: food.isExternal
            ? {
                name: food.name,
                caloriesPer100g: food.caloriesPer100g || 0,
                proteinPer100g: food.proteinPer100g || 0,
                carbsPer100g: food.carbsPer100g || 0,
                fatPer100g: food.fatPer100g || 0,
                category: food.category || 'ingredient',
                servingSizeDefault: food.servingSizeDefault || 100,
              }
            : null,
          foodName: food.name,
          grams: food.servingSizeDefault || 100,
          caloriesPer100g: food.caloriesPer100g || 0,
          proteinPer100g: food.proteinPer100g || 0,
          carbsPer100g: food.carbsPer100g || 0,
          fatPer100g: food.fatPer100g || 0,
        },
      ];
    });
  };

  const adjustGrams = (localKey, delta) => {
    setIngredients((prev) =>
      prev.map((item) =>
        item.localKey === localKey
          ? { ...item, grams: Math.max(1, item.grams + delta) }
          : item
      )
    );
  };

  const setExactGrams = (localKey, rawText) => {
    const cleaned = String(rawText).replace(/[^0-9.]/g, '');
    const parsed = Number(cleaned);
    setIngredients((prev) =>
      prev.map((item) =>
        item.localKey === localKey
          ? { ...item, grams: Number.isFinite(parsed) && parsed > 0 ? parsed : 0 }
          : item
      )
    );
  };

  const removeIngredient = (localKey) => {
    setIngredients((prev) => prev.filter((item) => item.localKey !== localKey));
  };

  const handleSave = async () => {
    const trimmed = name.trim();
    if (!trimmed) {
      setErrorMsg('Please enter a recipe name.');
      return;
    }
    if (ingredients.length === 0) {
      setErrorMsg('Add at least one meal or raw ingredient below.');
      return;
    }

    setSaving(true);
    setErrorMsg('');
    try {
      const created = await apiFetch('/nutrition/recipes', {
        method: 'POST',
        body: JSON.stringify({
          name: trimmed,
          servings,
          ingredients: ingredients.map((i) => ({
            foodItemId: i.foodItemId,
            externalFood: i.externalFood || undefined,
            grams: i.grams,
          })),
          logImmediately,
          mealName,
          date,
        }),
      });
      setName('');
      setServings(1);
      setIngredients([]);
      setSearch('');
      if (onSaved) onSaved(created);
      onClose();
    } catch (err) {
      setErrorMsg(
        err?.status === 401
          ? 'Sign in on Profile first to save custom recipes.'
          : err?.message || 'Could not save recipe.'
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={styles.container}>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={{ flex: 1 }}
        >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.headerRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.title}>Recipe Builder</Text>
              <Text style={styles.subtitle}>
                Combine raw ingredients (chicken, curd, oil, masala) into reusable meals
              </Text>
            </View>
            <NeuCircleButton
              onPress={onClose}
              accessibilityLabel="Close recipe builder"
              icon={<Ionicons name="close" size={20} color={COLORS.coral} />}
            />
          </View>

          <FloatingCard style={styles.formCard}>
            <Text style={styles.fieldLabel}>Recipe Name</Text>
            <NeuInput
              value={name}
              onChangeText={setName}
              placeholder="e.g. Air-Fried Marinated Chicken Bowl"
            />

            <View style={styles.servingsRow}>
              <View>
                <Text style={styles.fieldLabel}>Servings Yield</Text>
                <Text style={styles.helperText}>Splits total macros evenly per serving</Text>
              </View>
              <View style={styles.stepperControls}>
                <NeuCircleButton
                  size={40}
                  label="-"
                  onPress={() => setServings((s) => Math.max(1, s - 1))}
                  accessibilityLabel="Decrease servings"
                />
                <Text style={styles.servingsValue}>{servings}</Text>
                <NeuCircleButton
                  size={40}
                  label="+"
                  onPress={() => setServings((s) => Math.min(20, s + 1))}
                  accessibilityLabel="Increase servings"
                />
              </View>
            </View>
          </FloatingCard>

          <HeroFloatingCard style={styles.previewCard}>
            <View style={styles.previewTop}>
              <Text style={styles.previewTitle}>Per Serving Nutrition</Text>
              <Text style={styles.previewBatch}>
                Batch: {macroSummary.totalCalories} kcal
              </Text>
            </View>
            <View style={styles.macroGrid}>
              <View style={styles.macroCell}>
                <Text style={[styles.macroNum, { color: COLORS.amber }]}>
                  {macroSummary.perServingCalories}
                </Text>
                <Text style={styles.macroLbl}>kcal</Text>
              </View>
              <View style={styles.macroCell}>
                <Text style={styles.macroNum}>{macroSummary.perServingProtein}g</Text>
                <Text style={styles.macroLbl}>Protein</Text>
              </View>
              <View style={styles.macroCell}>
                <Text style={styles.macroNum}>{macroSummary.perServingCarbs}g</Text>
                <Text style={styles.macroLbl}>Carbs</Text>
              </View>
              <View style={styles.macroCell}>
                <Text style={styles.macroNum}>{macroSummary.perServingFat}g</Text>
                <Text style={styles.macroLbl}>Fat</Text>
              </View>
            </View>
          </HeroFloatingCard>

          <FloatingCard style={styles.formCard}>
            <Text style={styles.sectionHeading}>
              Selected Ingredients ({ingredients.length})
            </Text>
            {ingredients.length === 0 ? (
              <Text style={styles.emptyText}>
                Search and tap + on any raw ingredient or food below.
              </Text>
            ) : (
              ingredients.map((item) => (
                <InsetRow key={item.localKey} style={styles.selectedRow}>
                  <View style={styles.selectedTopRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.selectedName}>{item.foodName}</Text>
                      <Text style={styles.selectedMeta}>{item.grams} g</Text>
                    </View>
                    <View style={styles.ingActions}>
                      <Pressable
                        onPress={() => adjustGrams(item.localKey, -10)}
                        accessibilityRole="button"
                        style={[styles.miniBtn, FLOATING_BORDER]}
                      >
                        <Text style={styles.miniBtnText}>-10g</Text>
                      </Pressable>
                      <Pressable
                        onPress={() => adjustGrams(item.localKey, 25)}
                        accessibilityRole="button"
                        style={[styles.miniBtn, FLOATING_BORDER]}
                      >
                        <Text style={styles.miniBtnText}>+25g</Text>
                      </Pressable>
                      <Pressable
                        onPress={() => removeIngredient(item.localKey)}
                        accessibilityRole="button"
                        accessibilityLabel={`Remove ${item.foodName}`}
                        style={[styles.miniBtn, styles.removeBtn]}
                      >
                        <Ionicons name="trash-outline" size={14} color={COLORS.danger} />
                      </Pressable>
                    </View>
                  </View>
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={styles.presetChipRow}
                  >
                    {INGREDIENT_PRESETS.map((preset) => (
                      <Pressable
                        key={preset.label}
                        onPress={() => setExactGrams(item.localKey, preset.grams)}
                        accessibilityRole="button"
                        style={[
                          styles.presetChip,
                          FLOATING_BORDER,
                          item.grams === preset.grams && styles.presetChipActive,
                        ]}
                      >
                        <Text
                          style={[
                            styles.presetChipText,
                            item.grams === preset.grams && styles.presetChipTextActive,
                          ]}
                        >
                          {preset.label}
                        </Text>
                      </Pressable>
                    ))}
                  </ScrollView>
                  <NeuInput
                    value={item.grams ? String(item.grams) : ''}
                    onChangeText={(txt) => setExactGrams(item.localKey, txt)}
                    keyboardType="numeric"
                    placeholder="Grams (e.g. 14)"
                    accessibilityLabel={`${item.foodName} grams`}
                  />
                </InsetRow>
              ))
            )}
          </FloatingCard>

          <FloatingCard style={styles.formCard}>
            <View style={styles.logToggleRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.fieldLabel}>Log 1 serving right now</Text>
                <Text style={styles.helperText}>Adds directly to today's meal diary</Text>
              </View>
              <NeuToggle
                value={logImmediately}
                onValueChange={setLogImmediately}
                accessibilityLabel="Log recipe immediately"
              />
            </View>

            {logImmediately ? (
              <View style={styles.mealRow}>
                {MEALS.map((m) => {
                  const active = mealName === m;
                  return (
                    <Pressable
                      key={m}
                      onPress={() => setMealName(m)}
                      accessibilityRole="button"
                      style={[
                        styles.mealChip,
                        active ? styles.mealChipActive : [styles.mealChipInactive, FLOATING_BORDER],
                      ]}
                    >
                      <Text style={active ? styles.mealTextActive : styles.mealTextInactive}>
                        {m}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            ) : null}

            {errorMsg ? <Text style={styles.errorText}>{errorMsg}</Text> : null}

            <GradientPillButton
              title={logImmediately ? 'Save & Log Recipe' : 'Save Custom Recipe'}
              onPress={handleSave}
              loading={saving}
            />
          </FloatingCard>

          <FloatingCard style={styles.formCard}>
            <Text style={styles.sectionHeading}>Add Ingredients from Catalog</Text>
            <NeuInput
              value={search}
              onChangeText={setSearch}
              placeholder="Search chicken, curd, oil, masala, dal, rice..."
              leftElement={<Ionicons name="search" size={16} color={COLORS.textMuted} />}
            />
            {filteredFoods.map((food) => (
              <InsetRow key={`${food.isExternal ? 'ext' : 'loc'}-${food.id}-${food.name}`} style={styles.catalogRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.catalogName}>{food.name}</Text>
                  <Text style={styles.catalogMeta}>
                    {food.caloriesPer100g} kcal · P {food.proteinPer100g}g · F {food.fatPer100g || 0}g / 100g
                  </Text>
                </View>
                <NeuCircleButton
                  size={38}
                  variant="gradient"
                  label="+"
                  onPress={() => handleAddIngredient(food)}
                  accessibilityLabel={`Add ${food.name}`}
                />
              </InsetRow>
            ))}
          </FloatingCard>
        </ScrollView>
        </KeyboardAvoidingView>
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
    gap: SECTION_GAP,
    paddingBottom: 36,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: GRID_GAP,
  },
  title: {
    fontSize: 24,
    fontWeight: '800',
    color: COLORS.textPrimary,
  },
  subtitle: {
    fontSize: 12,
    color: COLORS.textMuted,
    marginTop: 2,
  },
  formCard: {
    gap: 12,
  },
  fieldLabel: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  helperText: {
    fontSize: 12,
    color: COLORS.textMuted,
    marginTop: 2,
  },
  servingsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  stepperControls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  servingsValue: {
    fontSize: 18,
    fontWeight: '800',
    color: COLORS.textPrimary,
    minWidth: 28,
    textAlign: 'center',
    ...TABULAR_NUMS,
  },
  previewCard: {
    gap: 12,
  },
  previewTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  previewTitle: {
    color: COLORS.textOnNavy,
    fontSize: 15,
    fontWeight: '800',
  },
  previewBatch: {
    color: COLORS.textMutedOnNavy,
    fontSize: 12,
    fontWeight: '600',
    ...TABULAR_NUMS,
  },
  macroGrid: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 8,
  },
  macroCell: {
    flex: 1,
    backgroundColor: COLORS.navySecondary,
    borderRadius: RADII.sm,
    paddingVertical: 10,
    alignItems: 'center',
  },
  macroNum: {
    color: COLORS.textOnNavy,
    fontSize: 16,
    fontWeight: '800',
    ...TABULAR_NUMS,
  },
  macroLbl: {
    color: COLORS.textMutedOnNavy,
    fontSize: 11,
    fontWeight: '600',
    marginTop: 2,
  },
  sectionHeading: {
    fontSize: 15,
    fontWeight: '800',
    color: COLORS.textPrimary,
  },
  emptyText: {
    fontSize: 13,
    color: COLORS.textMuted,
  },
  selectedRow: {
    flexDirection: 'column',
    gap: 8,
  },
  selectedTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  presetChipRow: {
    gap: 6,
  },
  presetChip: {
    backgroundColor: COLORS.surface,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADII.pill,
  },
  presetChipActive: {
    backgroundColor: COLORS.navy,
  },
  presetChipText: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.textMuted,
  },
  presetChipTextActive: {
    color: COLORS.textOnNavy,
  },
  selectedName: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  selectedMeta: {
    fontSize: 12,
    color: COLORS.coral,
    fontWeight: '700',
    marginTop: 2,
    ...TABULAR_NUMS,
  },
  ingActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  miniBtn: {
    backgroundColor: COLORS.surface,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: RADII.pill,
  },
  removeBtn: {
    backgroundColor: COLORS.surface,
  },
  miniBtnText: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.textPrimary,
    ...TABULAR_NUMS,
  },
  logToggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  mealRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  mealChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: RADII.pill,
  },
  mealChipActive: {
    backgroundColor: COLORS.navy,
  },
  mealChipInactive: {
    backgroundColor: COLORS.inset,
  },
  mealTextActive: {
    color: COLORS.textOnNavy,
    fontSize: 12,
    fontWeight: '700',
  },
  mealTextInactive: {
    color: COLORS.textMuted,
    fontSize: 12,
    fontWeight: '700',
  },
  errorText: {
    color: COLORS.danger,
    fontSize: 13,
    fontWeight: '600',
  },
  catalogRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  catalogName: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  catalogMeta: {
    fontSize: 12,
    color: COLORS.textMuted,
    marginTop: 2,
    ...TABULAR_NUMS,
  },
});
