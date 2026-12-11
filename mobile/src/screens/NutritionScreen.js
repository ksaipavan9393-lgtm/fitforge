import React, { useEffect, useMemo, useState } from 'react';
import {
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { apiFetch, ensureGuestSession } from '../config/api';
import { getLocalDateKey } from '../utils/dateUtils';
import { OFFLINE_INDIAN_FOODS } from '../utils/offlineFoods';
import {
  FadeSlideSection,
  FloatingCard,
  GradientPillButton,
  GradientRing,
  HeroFloatingCard,
  InsetRow,
  NeuCircleButton,
  NeuInput,
} from '../components/TactileUI';
import { NutritionSkeleton } from '../components/SkeletonLoader';
import RecipeBuilderModal from '../components/RecipeBuilderModal';
import CustomFoodModal from '../components/CustomFoodModal';
import FoodScannerModal from '../components/FoodScannerModal';
import { useFitForgeStore } from '../store/onboardingStore';
import { calculateNutritionPlan } from '../utils/nutritionCalc';
import {
  COLORS,
  FLOATING_BORDER,
  GRID_GAP,
  RADII,
  SCREEN_PAD,
  SECTION_GAP,
  TABULAR_NUMS,
} from '../theme/tokens';

const CATEGORIES = [
  { key: 'all', label: 'All' },
  { key: 'indian', label: 'Indian' },
  { key: 'protein', label: 'Proteins' },
  { key: 'ingredient', label: 'Ingredients' },
  { key: 'carb', label: 'Carbs' },
  { key: 'fat', label: 'Fats & Oil' },
  { key: 'dairy', label: 'Dairy' },
  { key: 'veg_fruit', label: 'Veg & Fruit' },
  { key: 'recipes', label: 'My Recipes' },
];

const MEALS = ['Breakfast', 'Lunch', 'Dinner', 'Snacks'];
const PORTION_OPTIONS = [
  { key: 'serving', label: '1 serving' },
  { key: 50, label: '1 Egg 50g' },
  { key: 35, label: '1 Roti 35g' },
  { key: 14, label: '1 Tbsp 14g' },
  { key: 150, label: '1 Katori 150g' },
  { key: 100, label: '100g' },
  { key: 200, label: '200g' },
];

export default function NutritionScreen() {
  const insets = useSafeAreaInsets();
  const queryClient = useQueryClient();
  const today = getLocalDateKey();
  const [search, setSearch] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [category, setCategory] = useState('all');
  const [activeMeal, setActiveMeal] = useState('Lunch');
  const [portionMode, setPortionMode] = useState('serving');
  const [customGrams, setCustomGrams] = useState('');
  const [loggingItemKey, setLoggingItemKey] = useState(null);
  const [expandedMeals, setExpandedMeals] = useState({
    Breakfast: true,
    Lunch: true,
    Dinner: true,
    Snacks: true,
  });
  const [recipeModalOpen, setRecipeModalOpen] = useState(false);
  const [customFoodModalOpen, setCustomFoodModalOpen] = useState(false);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [scannerMode, setScannerMode] = useState('barcode');

  const profile = useFitForgeStore((s) => s.profile);
  const draft = useFitForgeStore((s) => s.draft);
  const loggedFoods = useFitForgeStore((s) => s.loggedFoods);
  const logFoodItem = useFitForgeStore((s) => s.logFoodItem);

  const plan = useMemo(
    () => profile || calculateNutritionPlan(draft),
    [profile, draft]
  );

  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedQuery(search.trim());
    }, 280);
    return () => clearTimeout(t);
  }, [search]);

  const { data: foods = [], isLoading, isError, error, refetch } = useQuery({
    queryKey: ['foods', debouncedQuery],
    queryFn: async () => {
      try {
        const qParam = debouncedQuery
          ? `?q=${encodeURIComponent(debouncedQuery)}&limit=100`
          : '?limit=300';
        const res = await apiFetch(`/foods${qParam}`);
        return Array.isArray(res) && res.length > 0 ? res : OFFLINE_INDIAN_FOODS;
      } catch {
        return OFFLINE_INDIAN_FOODS;
      }
    },
  });

  const { data: baseFoods = [] } = useQuery({
    queryKey: ['foods', ''],
    queryFn: async () => {
      try {
        const res = await apiFetch('/foods?limit=300');
        return Array.isArray(res) && res.length > 0 ? res : OFFLINE_INDIAN_FOODS;
      } catch {
        return OFFLINE_INDIAN_FOODS;
      }
    },
  });

  const { data: recipes = [] } = useQuery({
    queryKey: ['recipes'],
    queryFn: async () => {
      try {
        return await apiFetch('/nutrition/recipes');
      } catch {
        return [];
      }
    },
  });

  const { data: serverLogs } = useQuery({
    queryKey: ['nutritionLogs', today],
    queryFn: async () => {
      try {
        return await apiFetch(`/nutrition/logs?date=${today}`);
      } catch {
        return null;
      }
    },
  });

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();

    if (category === 'recipes') {
      return recipes
        .filter((r) => !q || (r.name || '').toLowerCase().includes(q))
        .map((r) => ({ ...r, isRecipe: true }));
    }

    const seenNames = new Set((foods || []).map((f) => (f.name || '').toLowerCase()));
    const combinedCatalog = [
      ...(foods || []),
      ...OFFLINE_INDIAN_FOODS.filter((off) => !seenNames.has((off.name || '').toLowerCase())),
    ];

    const catalogMatches = combinedCatalog
      .filter((f) => {
        const c = (f.category || '').toLowerCase();
        const catMatch =
          category === 'all' ||
          (category === 'veg_fruit' ? c === 'vegetable' || c === 'fruit' : c === category) ||
          (f.isExternal && q.length >= 3 && f.source === 'openfoodfacts');
        const textMatch =
          !q ||
          (f.name || '').toLowerCase().includes(q) ||
          (f.description || '').toLowerCase().includes(q) ||
          c.includes(q);
        return catMatch && textMatch;
      })
      .map((f) => ({ ...f, isRecipe: false }));

    if (category === 'all' && recipes.length > 0) {
      const recipeMatches = recipes
        .filter((r) => !q || (r.name || '').toLowerCase().includes(q))
        .map((r) => ({ ...r, isRecipe: true }));
      return [...recipeMatches, ...catalogMatches];
    }

    return catalogMatches;
  }, [foods, recipes, search, category]);

  const localTotals = useMemo(() => {
    return loggedFoods.reduce(
      (acc, item) => {
        const factor = (item.portionSize || item.servingSizeDefault || 100) / 100;
        return {
          calories: acc.calories + Math.round((item.caloriesPer100g || 0) * factor),
          protein: acc.protein + Math.round((item.proteinPer100g || 0) * factor),
          carbs: acc.carbs + Math.round((item.carbsPer100g || 0) * factor),
          fat: acc.fat + Math.round((item.fatPer100g || 0) * factor),
        };
      },
      { calories: 0, protein: 0, carbs: 0, fat: 0 }
    );
  }, [loggedFoods]);

  const totals = serverLogs
    ? {
        calories: serverLogs.totalCalories,
        protein: serverLogs.totalProtein,
        carbs: serverLogs.totalCarbs,
        fat: serverLogs.totalFat,
      }
    : localTotals;

  const groupedMeals = useMemo(() => {
    const groups = { Breakfast: [], Lunch: [], Dinner: [], Snacks: [] };
    const items = serverLogs
      ? (serverLogs.items || []).map((x) => ({
          key: `srv-${x.id}`,
          serverId: x.id,
          name: x.foodName,
          mealName: x.mealName,
          portionLabel: x.customFoodId
            ? `${x.portionSize} srv`
            : `${Math.round(x.portionSize)}g`,
          calories: x.calories,
          protein: x.protein,
        }))
      : loggedFoods.map((entry) => ({
          key: entry.loggedId,
          serverId: null,
          name: entry.name,
          mealName: entry.mealName || 'Lunch',
          portionLabel: `${entry.portionSize || entry.servingSizeDefault || 100}g`,
          calories: Math.round(
            (entry.caloriesPer100g * (entry.portionSize || entry.servingSizeDefault || 100)) / 100
          ),
          protein: Math.round(
            (entry.proteinPer100g * (entry.portionSize || entry.servingSizeDefault || 100)) / 100
          ),
        }));

    items.forEach((entry) => {
      const targetGroup = MEALS.includes(entry.mealName) ? entry.mealName : 'Snacks';
      groups[targetGroup].push(entry);
    });
    return groups;
  }, [serverLogs, loggedFoods]);

  const getPortionGrams = (item) => {
    if (portionMode === 'custom') {
      const parsed = Number(customGrams);
      if (Number.isFinite(parsed) && parsed > 0) return parsed;
    }
    return portionMode === 'serving' ? item.servingSizeDefault || 100 : portionMode === 'custom' ? 100 : portionMode;
  };

  const handleLogFood = async (item) => {
    const itemKey = `${item.isRecipe ? 'rec' : item.isExternal ? 'ext' : 'food'}-${item.id}-${item.name}`;
    if (loggingItemKey === itemKey) return;
    setLoggingItemKey(itemKey);

    try {
      if (item.isRecipe) {
        try {
          await apiFetch('/nutrition/logs', {
            method: 'POST',
            body: JSON.stringify({
              customFoodId: item.id,
              mealName: activeMeal,
              servings: 1,
              date: today,
            }),
          });
          await queryClient.invalidateQueries({ queryKey: ['nutritionLogs', today] });
        } catch {
          // Offline fallback ignored for server custom recipes
        }
        return;
      }

      const grams = getPortionGrams(item);
      try {
        await ensureGuestSession();
        const payload = item.isExternal
          ? {
              externalFood: {
                name: item.name,
                caloriesPer100g: item.caloriesPer100g || 0,
                proteinPer100g: item.proteinPer100g || 0,
                carbsPer100g: item.carbsPer100g || 0,
                fatPer100g: item.fatPer100g || 0,
                category: item.category || 'openfoodfacts',
                servingSizeDefault: item.servingSizeDefault || 100,
              },
              mealName: activeMeal,
              portionSize: grams,
              date: today,
            }
          : {
              foodItemId: item.id,
              mealName: activeMeal,
              portionSize: grams,
              date: today,
            };

        await apiFetch('/nutrition/logs', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        await queryClient.invalidateQueries({ queryKey: ['nutritionLogs', today] });
        await queryClient.invalidateQueries({ queryKey: ['foods'] });
      } catch {
        logFoodItem({ ...item, mealName: activeMeal, portionSize: grams });
      }
    } finally {
      setLoggingItemKey(null);
    }
  };

  const handleDeleteLog = async (serverId) => {
    if (!serverId) return;
    try {
      await apiFetch(`/nutrition/logs/${serverId}`, { method: 'DELETE' });
      await queryClient.invalidateQueries({ queryKey: ['nutritionLogs', today] });
    } catch {
      // Ignore delete error if offline.
    }
  };

  const handleDeleteRecipe = async (recipeId) => {
    try {
      await apiFetch(`/nutrition/recipes/${recipeId}`, { method: 'DELETE' });
      await queryClient.invalidateQueries({ queryKey: ['recipes'] });
      await queryClient.invalidateQueries({ queryKey: ['nutritionLogs', today] });
    } catch {
      // Ignore error
    }
  };

  const toggleMealSection = (meal) => {
    setExpandedMeals((prev) => ({ ...prev, [meal]: !prev[meal] }));
  };

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={{ flex: 1 }}
      >
        <FlatList
          data={isLoading ? [] : filteredItems}
          keyExtractor={(item) =>
            `${item.isRecipe ? 'rec' : item.isExternal ? 'ext' : 'food'}-${item.id}-${item.name}`
          }
          contentContainerStyle={[
            styles.listContent,
            { paddingBottom: Math.max(insets.bottom + 156, 168) },
          ]}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          ListHeaderComponent={
            <View style={styles.headerBlock}>
              <FadeSlideSection>
                <View style={styles.topHeaderRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.title}>Eat &amp; Track</Text>
                    <Text style={styles.subtitle}>
                      {foods.length || 220} Indian, Global &amp; Raw Foods · {recipes.length} Recipes
                    </Text>
                  </View>
                </View>

                <View style={styles.actionBtnRow}>
                  <Pressable
                    onPress={() => setCustomFoodModalOpen(true)}
                    accessibilityRole="button"
                    accessibilityLabel="Add custom food"
                    style={[styles.secondaryActionChip, FLOATING_BORDER]}
                  >
                    <Ionicons name="add-circle-outline" size={16} color={COLORS.coral} />
                    <Text style={styles.actionChipText}>+ Custom Food</Text>
                  </Pressable>
                  <Pressable
                    onPress={() => setRecipeModalOpen(true)}
                    accessibilityRole="button"
                    accessibilityLabel="Create recipe"
                    style={[styles.secondaryActionChip, FLOATING_BORDER]}
                  >
                    <Ionicons name="restaurant-outline" size={16} color={COLORS.coral} />
                    <Text style={styles.actionChipText}>+ Create Recipe</Text>
                  </Pressable>
                </View>
              </FadeSlideSection>

              <FloatingCard animated style={styles.ringsCard}>
                <GradientRing
                  progress={Math.min(1, totals.calories / Math.max(1, plan.dailyCalories)) || 0.06}
                  size={96}
                  strokeWidth={9}
                  valueText={`${totals.calories}`}
                  label={`of ${plan.dailyCalories}`}
                />
                <GradientRing
                  progress={Math.min(1, totals.protein / Math.max(1, plan.proteinGrams)) || 0.06}
                  size={96}
                  strokeWidth={9}
                  valueText={`${totals.protein}g`}
                  label={`of ${plan.proteinGrams}g P`}
                />
                <GradientRing
                  progress={Math.min(1, totals.carbs / Math.max(1, plan.carbsGrams)) || 0.06}
                  size={96}
                  strokeWidth={9}
                  valueText={`${totals.carbs}g`}
                  label={`of ${plan.carbsGrams}g C`}
                />
              </FloatingCard>

              <FloatingCard style={styles.diaryCard}>
                <View style={styles.diaryHeader}>
                  <Text style={styles.diaryTitle}>Daily Meal Diary</Text>
                  <Text style={styles.diaryFat}>
                    Fat: {totals.fat || 0}g / {plan.fatGrams}g
                  </Text>
                </View>
                {MEALS.map((meal) => {
                  const mealItems = groupedMeals[meal] || [];
                  const mealCals = mealItems.reduce((sum, x) => sum + (x.calories || 0), 0);
                  const mealProtein = mealItems.reduce((sum, x) => sum + (x.protein || 0), 0);
                  const open = expandedMeals[meal];
                  return (
                    <View key={meal} style={styles.mealSection}>
                      <Pressable
                        onPress={() => toggleMealSection(meal)}
                        accessibilityRole="button"
                        accessibilityState={{ expanded: open }}
                        accessibilityLabel={`${meal} meal section, ${mealItems.length} items`}
                        style={styles.mealHeaderBtn}
                      >
                        <View style={styles.mealTitleLeft}>
                          <Ionicons
                            name={open ? 'chevron-down' : 'chevron-forward'}
                            size={16}
                            color={COLORS.coral}
                          />
                          <Text style={styles.mealHeaderName}>{meal}</Text>
                          <Text style={styles.mealCount}>({mealItems.length})</Text>
                        </View>
                        <Text style={styles.mealTotals}>
                          {mealCals} kcal · {mealProtein}g P
                        </Text>
                      </Pressable>

                      {open && mealItems.length > 0 ? (
                        <View style={styles.mealItemsWrap}>
                          {mealItems.map((entry) => (
                            <InsetRow key={entry.key} style={styles.loggedRow}>
                              <View style={{ flex: 1 }}>
                                <Text style={styles.loggedName}>{entry.name}</Text>
                                <Text style={styles.loggedMeta}>
                                  {entry.portionLabel} · {entry.calories} kcal · {entry.protein}g P
                                </Text>
                              </View>
                              {entry.serverId ? (
                                <Pressable
                                  onPress={() => handleDeleteLog(entry.serverId)}
                                  accessibilityRole="button"
                                  accessibilityLabel={`Delete ${entry.name}`}
                                  style={styles.deleteChip}
                                >
                                  <Ionicons name="trash-outline" size={15} color={COLORS.coral} />
                                </Pressable>
                              ) : null}
                            </InsetRow>
                          ))}
                        </View>
                      ) : null}
                    </View>
                  );
                })}
              </FloatingCard>

              <FloatingCard style={styles.controlsCard}>
                <Text style={styles.controlLabel}>Log into meal:</Text>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  keyboardShouldPersistTaps="handled"
                  contentContainerStyle={styles.pillRow}
                >
                  {MEALS.map((meal) => {
                    const selected = activeMeal === meal;
                    return (
                      <Pressable
                        key={meal}
                        onPress={() => setActiveMeal(meal)}
                        accessibilityRole="button"
                        accessibilityState={{ selected }}
                        accessibilityLabel={`Log into ${meal}`}
                        style={[
                          styles.smallPill,
                          selected ? styles.smallPillNavy : [styles.smallPillLight, FLOATING_BORDER],
                        ]}
                      >
                        <Text style={selected ? styles.pillTextOnDark : styles.pillTextMuted}>
                          {meal}
                        </Text>
                      </Pressable>
                    );
                  })}
                </ScrollView>

                <Text style={styles.controlLabel}>Indian Portion / Gram Presets:</Text>
                <View style={styles.pillWrapRow}>
                  {PORTION_OPTIONS.map((opt) => {
                    const selected = portionMode === opt.key;
                    return (
                      <Pressable
                        key={String(opt.key)}
                        onPress={() => setPortionMode(opt.key)}
                        accessibilityRole="button"
                        accessibilityState={{ selected }}
                        accessibilityLabel={`Portion ${opt.label}`}
                        style={[
                          styles.smallPill,
                          selected ? styles.smallPillCoral : [styles.smallPillLight, FLOATING_BORDER],
                        ]}
                      >
                        <Text
                          style={[
                            selected ? styles.pillTextOnDark : styles.pillTextMuted,
                            styles.pillTextWrap,
                          ]}
                          numberOfLines={2}
                          adjustsFontSizeToFit
                          minimumFontScale={0.85}
                        >
                          {opt.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
                <View style={styles.customGramRow}>
                  <NeuInput
                    value={customGrams}
                    onChangeText={(txt) => {
                      const cleaned = txt.replace(/[^0-9.]/g, '');
                      setCustomGrams(cleaned);
                      if (cleaned) setPortionMode('custom');
                    }}
                    keyboardType="numeric"
                    placeholder="Custom grams (e.g. 75)"
                    accessibilityLabel="Custom portion grams"
                    style={{ flex: 1 }}
                  />
                </View>
              </FloatingCard>

                <View style={styles.actionBtnRow}>
                  <Pressable
                    onPress={() => {
                      setScannerMode('barcode');
                      setScannerOpen(true);
                    }}
                    accessibilityRole="button"
                    accessibilityLabel="Scan Barcode"
                    style={[styles.secondaryActionChip, FLOATING_BORDER]}
                  >
                    <Ionicons name="barcode-outline" size={16} color={COLORS.coral} />
                    <Text style={styles.actionChipText}>Scan Barcode</Text>
                  </Pressable>
                  <Pressable
                    onPress={() => {
                      setScannerMode('photo');
                      setScannerOpen(true);
                    }}
                    accessibilityRole="button"
                    accessibilityLabel="Snap Meal"
                    style={[styles.secondaryActionChip, FLOATING_BORDER]}
                  >
                    <Ionicons name="camera-outline" size={16} color={COLORS.coral} />
                    <Text style={styles.actionChipText}>Snap Meal</Text>
                  </Pressable>
                </View>

                <NeuInput
                  variant="navy"
                  value={search}
                  onChangeText={setSearch}
                  placeholder="Search all foods, chicken, dal, oil, masala..."
                  leftElement={<Ionicons name="search" size={18} color={COLORS.amber} />}
                  accessibilityLabel="Search foods"
                />

              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                keyboardShouldPersistTaps="handled"
                contentContainerStyle={styles.categoryRow}
              >
                {CATEGORIES.map((cat) => {
                  const active = category === cat.key;
                  return (
                    <Pressable
                      key={cat.key}
                      onPress={() => setCategory(cat.key)}
                      accessibilityRole="button"
                      accessibilityState={{ selected: active }}
                      accessibilityLabel={`Filter by ${cat.label}`}
                      style={[
                        styles.catPill,
                        !active && [styles.catPillInactive, FLOATING_BORDER],
                      ]}
                    >
                      {active ? (
                        <LinearGradient
                          colors={COLORS.gradient}
                          start={{ x: 0, y: 0.5 }}
                          end={{ x: 1, y: 0.5 }}
                          style={styles.catGradient}
                        >
                          <Text style={styles.catTextActive}>{cat.label}</Text>
                        </LinearGradient>
                      ) : (
                        <Text style={styles.catTextInactive}>{cat.label}</Text>
                      )}
                    </Pressable>
                  );
                })}
              </ScrollView>

              {isLoading ? <NutritionSkeleton /> : null}
            </View>
          }
          renderItem={({ item }) => {
            const itemKey = `${item.isRecipe ? 'rec' : item.isExternal ? 'ext' : 'food'}-${item.id}-${item.name}`;
            const isLoggingThis = loggingItemKey === itemKey;
            if (item.isRecipe) {
              return (
                <HeroFloatingCard style={styles.foodCard}>
                  <View style={styles.foodInfo}>
                    <Text style={[styles.foodName, { color: COLORS.textOnNavy }]}>
                      {item.name} · Recipe
                    </Text>
                    <Text style={styles.recipeMeta}>
                      1 serving ({Math.round(item.servingSizeGrams || 100)}g) ·{' '}
                      {item.caloriesPerServing} kcal
                    </Text>
                    <Text style={[styles.macroLine, { color: COLORS.amber }]}>
                      P {item.proteinPerServing}g · C {item.carbsPerServing}g · F{' '}
                      {item.fatPerServing}g
                    </Text>
                  </View>
                  <View style={styles.recipeActions}>
                    <Pressable
                      onPress={() => handleDeleteRecipe(item.id)}
                      accessibilityRole="button"
                      accessibilityLabel={`Delete recipe ${item.name}`}
                      style={styles.recipeDeleteBtn}
                    >
                      <Ionicons name="trash-outline" size={16} color={COLORS.coral} />
                    </Pressable>
                    <NeuCircleButton
                      variant="gradient"
                      size={48}
                      label={isLoggingThis ? '…' : '+'}
                      disabled={isLoggingThis}
                      onPress={() => handleLogFood(item)}
                      accessibilityLabel={`Log ${item.name} to ${activeMeal}`}
                    />
                  </View>
                </HeroFloatingCard>
              );
            }

            const grams = getPortionGrams(item);
            const factor = grams / 100;
            const scaledCals = Math.round((item.caloriesPer100g || 0) * factor);
            const scaledProtein = Math.round((item.proteinPer100g || 0) * factor);
            const scaledCarbs = Math.round((item.carbsPer100g || 0) * factor);
            const scaledFat = Math.round((item.fatPer100g || 0) * factor);

            return (
              <FloatingCard style={styles.foodCard}>
                <View style={styles.foodInfo}>
                  <View style={styles.foodTitleRow}>
                    <Text style={styles.foodName} numberOfLines={2}>
                      {item.name}
                    </Text>
                    {item.isExternal ? (
                      <View style={styles.extBadge}>
                        <Text style={styles.extBadgeText}>Open Food Facts</Text>
                      </View>
                    ) : null}
                  </View>
                  <Text style={styles.foodMeta}>
                    {grams}g · {scaledCals} kcal · {item.category}
                  </Text>
                  <Text style={styles.macroLine}>
                    P {scaledProtein}g · C {scaledCarbs}g · F {scaledFat}g
                  </Text>
                </View>
                <NeuCircleButton
                  variant="gradient"
                  size={48}
                  label={isLoggingThis ? '…' : '+'}
                  disabled={isLoggingThis}
                  onPress={() => handleLogFood(item)}
                  accessibilityLabel={`Log ${item.name} to ${activeMeal}`}
                />
              </FloatingCard>
            );
          }}
          ListEmptyComponent={
            isLoading ? null : isError ? (
              <FloatingCard style={styles.stateCard}>
                <Text style={styles.errorText}>
                  {error?.message || 'Unable to load food catalog.'}
                </Text>
                <GradientPillButton title="Retry" onPress={refetch} />
              </FloatingCard>
            ) : (
              <FloatingCard style={styles.stateCard}>
                <Text style={styles.stateText}>
                  No foods match "{search || category}".
                </Text>
              </FloatingCard>
            )
          }
        />

        <RecipeBuilderModal
          visible={recipeModalOpen}
          onClose={() => setRecipeModalOpen(false)}
          foods={baseFoods.length > 0 ? baseFoods : foods}
          defaultMeal={activeMeal}
          date={today}
          onSaved={() => {
            queryClient.invalidateQueries({ queryKey: ['recipes'] });
            queryClient.invalidateQueries({ queryKey: ['nutritionLogs', today] });
          }}
        />

        <CustomFoodModal
          visible={customFoodModalOpen}
          onClose={() => setCustomFoodModalOpen(false)}
          onSaved={() => {
            queryClient.invalidateQueries({ queryKey: ['foods'] });
          }}
        />

        <FoodScannerModal
          visible={scannerOpen}
          initialMode={scannerMode}
          defaultMeal={activeMeal}
          onClose={() => setScannerOpen(false)}
          onLogged={() => {
            queryClient.invalidateQueries({ queryKey: ['nutritionLogs', today] });
            queryClient.invalidateQueries({ queryKey: ['foods'] });
          }}
          onOfflineLog={(foodItem) => logFoodItem(foodItem)}
        />
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.canvas,
  },
  listContent: {
    padding: SCREEN_PAD,
    paddingBottom: 168,
    gap: 10,
    width: '100%',
    maxWidth: 1440,
    alignSelf: 'center',
  },
  headerBlock: {
    gap: SECTION_GAP,
    marginBottom: 4,
  },
  topHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  title: {
    fontSize: 26,
    fontWeight: '800',
    color: COLORS.textPrimary,
  },
  subtitle: {
    fontSize: 12,
    color: COLORS.textMuted,
    marginTop: 2,
  },
  actionBtnRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: GRID_GAP,
    marginTop: 10,
  },
  secondaryActionChip: {
    flex: 1,
    minWidth: 140,
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: COLORS.surface,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: RADII.pill,
  },
  actionChipText: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.textPrimary,
    flexShrink: 1,
    textAlign: 'center',
  },
  ringsCard: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-around',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 14,
    paddingHorizontal: 8,
  },
  diaryCard: {
    gap: 8,
    paddingVertical: 14,
  },
  diaryHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  diaryTitle: {
    color: COLORS.textPrimary,
    fontSize: 15,
    fontWeight: '800',
  },
  diaryFat: {
    color: COLORS.textMuted,
    fontSize: 12,
    fontWeight: '600',
    ...TABULAR_NUMS,
  },
  mealSection: {
    borderTopWidth: 1,
    borderTopColor: 'rgba(15, 23, 42, 0.06)',
    paddingTop: 8,
  },
  mealHeaderBtn: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    minHeight: 48,
    paddingVertical: 8,
  },
  mealTitleLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  mealHeaderName: {
    color: COLORS.textPrimary,
    fontSize: 14,
    fontWeight: '700',
  },
  mealCount: {
    color: COLORS.textMuted,
    fontSize: 12,
    ...TABULAR_NUMS,
  },
  mealTotals: {
    color: COLORS.coral,
    fontSize: 12,
    fontWeight: '700',
    ...TABULAR_NUMS,
  },
  mealItemsWrap: {
    gap: 6,
    marginTop: 6,
    paddingLeft: 14,
  },
  loggedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 8,
  },
  loggedName: {
    color: COLORS.textPrimary,
    fontSize: 13,
    fontWeight: '700',
  },
  loggedMeta: {
    color: COLORS.textMuted,
    fontSize: 11,
    marginTop: 2,
    ...TABULAR_NUMS,
  },
  deleteChip: {
    minWidth: 48,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  controlsCard: {
    gap: 8,
    paddingVertical: 12,
  },
  customGramRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 2,
  },
  controlLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.textMuted,
  },
  pillRow: {
    gap: 8,
  },
  pillWrapRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  smallPill: {
    minWidth: 48,
    minHeight: 48,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: RADII.pill,
  },
  pillTextWrap: {
    textAlign: 'center',
    flexShrink: 1,
  },
  smallPillNavy: {
    backgroundColor: COLORS.navy,
  },
  smallPillCoral: {
    backgroundColor: COLORS.coral,
  },
  smallPillLight: {
    backgroundColor: COLORS.inset,
  },
  pillTextOnDark: {
    color: COLORS.textOnNavy,
    fontSize: 12,
    fontWeight: '700',
  },
  pillTextMuted: {
    color: COLORS.textPrimary,
    fontSize: 12,
    fontWeight: '600',
  },
  categoryRow: {
    gap: 8,
    paddingVertical: 2,
  },
  catPill: {
    minWidth: 48,
    minHeight: 48,
    borderRadius: RADII.pill,
    overflow: 'hidden',
  },
  catPillInactive: {
    backgroundColor: COLORS.surface,
    minWidth: 48,
    minHeight: 48,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  catGradient: {
    minHeight: 48,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 15,
    paddingVertical: 10,
    borderRadius: RADII.pill,
  },
  catTextActive: {
    color: COLORS.textOnNavy,
    fontSize: 13,
    fontWeight: '700',
  },
  catTextInactive: {
    color: COLORS.textMuted,
    fontSize: 13,
    fontWeight: '600',
  },
  foodCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    padding: 14,
  },
  foodInfo: {
    flex: 1,
  },
  foodTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
  },
  foodName: {
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  extBadge: {
    backgroundColor: COLORS.inset,
    borderRadius: RADII.pill,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  extBadgeText: {
    fontSize: 10,
    fontWeight: '700',
    color: COLORS.coral,
  },
  foodMeta: {
    fontSize: 12,
    color: COLORS.textMuted,
    marginTop: 2,
    textTransform: 'capitalize',
    ...TABULAR_NUMS,
  },
  recipeMeta: {
    fontSize: 12,
    color: COLORS.textMutedOnNavy,
    marginTop: 2,
    ...TABULAR_NUMS,
  },
  recipeActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  recipeDeleteBtn: {
    minWidth: 48,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: RADII.pill,
    backgroundColor: 'rgba(255,255,255,0.08)',
  },
  macroLine: {
    fontSize: 12,
    color: COLORS.coral,
    fontWeight: '700',
    marginTop: 4,
    ...TABULAR_NUMS,
  },
  stateCard: {
    alignItems: 'center',
    gap: 12,
  },
  stateText: {
    color: COLORS.textMuted,
    fontSize: 14,
  },
  errorText: {
    color: COLORS.danger,
    fontSize: 14,
    textAlign: 'center',
  },
});
