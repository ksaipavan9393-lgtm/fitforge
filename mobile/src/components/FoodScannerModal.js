import React, { useEffect, useMemo, useState } from 'react';
import {
  Image,
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { apiFetch, ensureGuestSession } from '../config/api';
import { getLocalDateKey } from '../utils/dateUtils';
import { OFFLINE_INDIAN_FOODS } from '../utils/offlineFoods';
import {
  FloatingCard,
  GradientPillButton,
  HeroFloatingCard,
  NeuCircleButton,
  NeuInput,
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

function normalizeImageMime(mimeType, uri) {
  const lower = String(mimeType || '').trim().toLowerCase();
  if (lower === 'image/jpg' || lower === 'image/jpeg') return 'image/jpeg';
  if (lower === 'image/png' || lower === 'image/webp') return lower;
  const u = String(uri || '').toLowerCase();
  if (u.endsWith('.png')) return 'image/png';
  if (u.endsWith('.webp')) return 'image/webp';
  return 'image/jpeg';
}

function cleanPortionLabel(portionLabel) {
  return String(portionLabel || '')
    .trim()
    .replace(/\s*\(\d+(?:\.\d+)?\s*g\)$/i, '')
    .trim();
}

function formatPortionBadge(portionLabel, grams) {
  const roundedGrams = Math.round(Number(grams) || 100);
  const cleaned = cleanPortionLabel(portionLabel);
  if (!cleaned || /^\d+(?:\.\d+)?\s*g$/i.test(cleaned)) {
    return `${roundedGrams}g`;
  }
  return `${cleaned} (${roundedGrams}g)`;
}

function getPortionPresetsForItem(item) {
  const lower = String(item?.name || '').toLowerCase();
  if (/\b(roti|chapati|naan|paratha)\b/i.test(lower)) {
    return [
      { key: '1roti', label: '1 roti', grams: 35 },
      { key: '2roti', label: '2 rotis', grams: 70 },
      { key: '100g', label: '100g', grams: 100 },
      { key: '150g', label: '150g', grams: 150 },
    ];
  }
  if (/\begg\b/i.test(lower)) {
    return [
      { key: '1egg', label: '1 whole egg', grams: 50 },
      { key: '2egg', label: '2 eggs', grams: 100 },
      { key: '150g', label: '150g', grams: 150 },
      { key: '200g', label: '200g', grams: 200 },
    ];
  }
  const baseServing = Math.round(Number(item?.baseServingGrams || item?.grams) || 0);
  const stdGrams = [100, 150, 200, 250];
  const presets = stdGrams.map((g) => ({ key: `${g}g`, label: `${g}g`, grams: g }));
  if (baseServing > 0) {
    presets.push({ key: 'serving', label: '1 serving', grams: baseServing });
  }
  return presets;
}

function resolveInitialPresetKey(item, presets) {
  const g = Math.round(Number(item?.grams) || 100);
  const label = cleanPortionLabel(item?.portionLabel).toLowerCase();
  const byLabel = presets.find((p) => p.label.toLowerCase() === label && Math.round(p.grams) === g);
  if (byLabel) return byLabel.key;
  const byExactGrams = presets.find((p) => Math.round(p.grams) === g && p.key !== 'serving');
  if (byExactGrams) return byExactGrams.key;
  const servingOpt = presets.find((p) => p.key === 'serving');
  return servingOpt ? servingOpt.key : presets[0].key;
}

function buildOfflinePhotoFallback(mealType, hintText) {
  const cleanList = OFFLINE_INDIAN_FOODS.filter((f) => {
    const lower = (f.name || '').toLowerCase();
    return lower !== 'curd' && lower !== 'plain curd' && lower !== 'dahi' && !lower.startsWith('curd ');
  });
  const seeds = hintText && hintText.trim()
    ? hintText.toLowerCase().split(/[\s,;]+/).filter(Boolean)
    : mealType === 'Breakfast'
      ? ['idli', 'egg', 'oats']
      : mealType === 'Snacks'
        ? ['chana', 'banana', 'peanut']
        : ['roti', 'dal', 'paneer'];

  const picked = [];
  for (const s of seeds) {
    const match = cleanList.find((f) =>
      !picked.some((p) => p.name === f.name) && (f.name || '').toLowerCase().includes(s)
    );
    if (match) {
      const lower = match.name.toLowerCase();
      const grams = lower.includes('roti') ? 35 : lower.includes('egg') ? 50 : lower.includes('dal') ? 150 : (match.servingSizeDefault || 100);
      const portionLabel = grams === 35 ? '1 roti' : grams === 50 ? '1 whole egg' : grams === 150 ? '1 katori' : '100 g';
      const factor = grams / 100;
      picked.push({
        foodItemId: match.id > 0 ? match.id : null,
        name: match.name,
        portionLabel,
        grams,
        caloriesPer100g: match.caloriesPer100g || 0,
        proteinPer100g: match.proteinPer100g || 0,
        carbsPer100g: match.carbsPer100g || 0,
        fatPer100g: match.fatPer100g || 0,
        calories: Math.round((match.caloriesPer100g || 0) * factor),
        protein: Math.round((match.proteinPer100g || 0) * factor),
        carbs: Math.round((match.carbsPer100g || 0) * factor),
        fat: Math.round((match.fatPer100g || 0) * factor),
        confidence: 0.8,
      });
    }
    if (picked.length >= 3) break;
  }
  return picked;
}

export default function FoodScannerModal({
  visible,
  defaultMeal = 'Lunch',
  onClose,
  onLogged,
  onOfflineLog,
}) {
  const insets = useSafeAreaInsets();
  const today = getLocalDateKey();
  const [mealName, setMealName] = useState(defaultMeal || 'Lunch');
  const [selectedPhoto, setSelectedPhoto] = useState(null);
  const [mealHint, setMealHint] = useState('');
  const [analyzingPhoto, setAnalyzingPhoto] = useState(false);
  const [photoError, setPhotoError] = useState('');
  const [photoSource, setPhotoSource] = useState('');
  const [scannedItems, setScannedItems] = useState([]);
  const [loggingAll, setLoggingAll] = useState(false);

  useEffect(() => {
    if (visible) {
      setMealName(defaultMeal || 'Lunch');
      setPhotoError('');
    } else {
      setSelectedPhoto(null);
      setScannedItems([]);
      setPhotoError('');
      setPhotoSource('');
    }
  }, [visible, defaultMeal]);

  const analyzePhotoPayload = async (imageBase64, mimeType) => {
    Keyboard.dismiss();
    const hasPhoto = Boolean(imageBase64 && String(imageBase64).trim().length > 32);
    const trimmedHint = mealHint.trim();
    if (!hasPhoto && !trimmedHint) {
      setPhotoError('Take or select a meal photo, or enter a short meal hint first.');
      return;
    }

    setAnalyzingPhoto(true);
    setPhotoError('');
    try {
      await ensureGuestSession();
      const resp = await apiFetch('/nutrition/scan-photo', {
        method: 'POST',
        timeoutMs: 25000,
        body: JSON.stringify({
          imageBase64: hasPhoto ? imageBase64 : null,
          mimeType: normalizeImageMime(mimeType),
          mealType: mealName,
          hintText: trimmedHint || null,
        }),
      });

      if (resp?.source === 'vision-error' || resp?.error) {
        setPhotoSource('vision-error');
        setScannedItems([]);
        setPhotoError(
          resp?.error ||
            'AI Vision could not analyze this photo right now. Retry or add a brief meal hint below.'
        );
        return;
      }

      const itemsList = Array.isArray(resp?.items) ? resp.items : [];
      if (hasPhoto && !trimmedHint && resp?.source !== 'vision') {
        setPhotoSource('vision-error');
        setScannedItems([]);
        setPhotoError(
          'AI Vision is unavailable right now. Check your network/API configuration or enter a brief meal hint.'
        );
        return;
      }

      setPhotoSource(resp?.source || 'catalog-fallback');
      setScannedItems(
        itemsList.map((item, idx) => {
          const enriched = {
            ...item,
            _key: `${idx}-${item.name}`,
            baseServingGrams: item.grams || 100,
          };
          const presets = getPortionPresetsForItem(enriched);
          enriched.selectedPresetKey = resolveInitialPresetKey(enriched, presets);
          return enriched;
        })
      );
    } catch (err) {
      if (hasPhoto && !trimmedHint) {
        setPhotoSource('vision-error');
        setScannedItems([]);
        setPhotoError(
          err?.message ||
            'AI Vision service unreachable — check your Wi-Fi connection to FitForge.API or enter a meal hint.'
        );
        return;
      }
      setPhotoSource('offline-fallback');
      setScannedItems(
        buildOfflinePhotoFallback(mealName, mealHint).map((item, idx) => {
          const enriched = {
            ...item,
            _key: `off-${idx}-${item.name}`,
            baseServingGrams: item.grams || 100,
          };
          const presets = getPortionPresetsForItem(enriched);
          enriched.selectedPresetKey = resolveInitialPresetKey(enriched, presets);
          return enriched;
        })
      );
    } finally {
      setAnalyzingPhoto(false);
    }
  };

  const handleAnalyzeMeal = () => {
    Keyboard.dismiss();
    return analyzePhotoPayload(
      selectedPhoto?.base64 || null,
      selectedPhoto?.mimeType || 'image/jpeg'
    );
  };

  const handleCapturePhoto = async () => {
    setPhotoError('');
    if (Platform.OS === 'web') {
      return handlePickFromGallery();
    }
    try {
      const perm = await ImagePicker.requestCameraPermissionsAsync();
      if (!perm?.granted) {
        setPhotoError('Camera permission denied. Choose from gallery or analyze by hint below.');
        return;
      }
      const res = await ImagePicker.launchCameraAsync({
        mediaTypes: ['images'],
        base64: true,
        quality: 0.7,
        allowsEditing: false,
      });
      if (!res.canceled && res.assets?.[0]) {
        const asset = res.assets[0];
        if (!asset.base64) {
          setPhotoError('Could not read camera image data. Please try again.');
          return;
        }
        setSelectedPhoto({
          uri: asset.uri,
          base64: asset.base64,
          mimeType: normalizeImageMime(asset.mimeType, asset.uri),
        });
        setScannedItems([]);
        setPhotoSource('');
      }
    } catch {
      setPhotoError('Camera unavailable on this device. Choose from gallery or enter a meal hint.');
    }
  };

  const handlePickFromGallery = async () => {
    setPhotoError('');
    try {
      if (Platform.OS !== 'web') {
        const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (!perm?.granted) {
          setPhotoError('Gallery permission denied.');
          return;
        }
      }
      const res = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        base64: true,
        quality: 0.7,
      });
      if (!res.canceled && res.assets?.[0]) {
        const asset = res.assets[0];
        if (!asset.base64) {
          setPhotoError('Could not read selected image bytes. Please choose a JPEG or PNG photo.');
          return;
        }
        setSelectedPhoto({
          uri: asset.uri,
          base64: asset.base64,
          mimeType: normalizeImageMime(asset.mimeType, asset.uri),
        });
        setScannedItems([]);
        setPhotoSource('');
      }
    } catch {
      setPhotoError('Could not open image library.');
    }
  };

  const handleChangeScannedPortion = (itemKey, portionOption) => {
    setScannedItems((prev) =>
      prev.map((item) => {
        if (item._key !== itemKey) return item;
        const grams = portionOption.grams;
        const factor = grams / 100;
        return {
          ...item,
          selectedPresetKey: portionOption.key,
          portionLabel: portionOption.label,
          grams,
          calories: Math.round((item.caloriesPer100g || 0) * factor),
          protein: Math.round((item.proteinPer100g || 0) * factor),
          carbs: Math.round((item.carbsPer100g || 0) * factor),
          fat: Math.round((item.fatPer100g || 0) * factor),
        };
      })
    );
  };

  const handleRemoveScannedItem = (itemKey) => {
    setScannedItems((prev) => prev.filter((item) => item._key !== itemKey));
  };

  const scannedTotals = useMemo(() => {
    return scannedItems.reduce(
      (acc, item) => ({
        calories: acc.calories + (item.calories || 0),
        protein: acc.protein + (item.protein || 0),
        carbs: acc.carbs + (item.carbs || 0),
        fat: acc.fat + (item.fat || 0),
      }),
      { calories: 0, protein: 0, carbs: 0, fat: 0 }
    );
  }, [scannedItems]);

  const handleLogAllItems = async () => {
    if (scannedItems.length === 0 || loggingAll) return;
    setLoggingAll(true);
    setPhotoError('');
    try {
      await ensureGuestSession();
      for (const item of scannedItems) {
        const grams = Math.max(1, Number(item.grams) || 100);
        const payload = item.foodItemId > 0
          ? {
              foodItemId: item.foodItemId,
              mealName,
              portionSize: grams,
              date: today,
            }
          : {
              externalFood: {
                name: item.name,
                caloriesPer100g: item.caloriesPer100g || 0,
                proteinPer100g: item.proteinPer100g || 0,
                carbsPer100g: item.carbsPer100g || 0,
                fatPer100g: item.fatPer100g || 0,
                category: 'indian',
                servingSizeDefault: grams,
              },
              mealName,
              portionSize: grams,
              date: today,
            };

        try {
          await apiFetch('/nutrition/logs', {
            method: 'POST',
            body: JSON.stringify(payload),
          });
        } catch {
          if (onOfflineLog) {
            onOfflineLog({
              id: item.foodItemId || `scan-${Date.now()}`,
              name: item.name,
              caloriesPer100g: item.caloriesPer100g || 0,
              proteinPer100g: item.proteinPer100g || 0,
              carbsPer100g: item.carbsPer100g || 0,
              fatPer100g: item.fatPer100g || 0,
              mealName,
              portionSize: grams,
            });
          }
        }
      }
      if (onLogged) onLogged();
      onClose();
    } finally {
      setLoggingAll(false);
    }
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={{ flex: 1 }}
        >
          <ScrollView
            contentContainerStyle={[
              styles.scrollContent,
              { paddingBottom: Math.max(insets.bottom + 40, 48) },
            ]}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
            showsVerticalScrollIndicator={false}
          >
            <View style={styles.headerRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.title}>Snap Meal</Text>
                <Text style={styles.subtitle}>
                  Snap Indian &amp; global meals or describe dishes for instant macro estimates
                </Text>
              </View>
              <NeuCircleButton
                onPress={onClose}
                accessibilityLabel="Close Snap Meal"
                icon={<Ionicons name="close" size={20} color={COLORS.coral} />}
              />
            </View>

            <FloatingCard style={styles.mealCard}>
              <Text style={styles.sectionLabel}>Target Meal</Text>
              <View style={styles.pillWrapRow}>
                {MEALS.map((meal) => {
                  const selected = mealName === meal;
                  return (
                    <Pressable
                      key={meal}
                      onPress={() => setMealName(meal)}
                      accessibilityRole="button"
                      accessibilityState={{ selected }}
                      accessibilityLabel={`Log scanner meal to ${meal}`}
                      style={[
                        styles.pillBtn,
                        selected ? styles.pillBtnNavy : [styles.pillBtnLight, FLOATING_BORDER],
                      ]}
                    >
                      <Text
                        style={[
                          selected ? styles.pillTextDark : styles.pillTextLight,
                          styles.pillLabelWrap,
                        ]}
                        numberOfLines={2}
                        adjustsFontSizeToFit
                        minimumFontScale={0.85}
                      >
                        {meal}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </FloatingCard>

            <FloatingCard style={styles.sectionCard}>
              <Text style={styles.sectionTitle}>Snap Meal Photo</Text>
              <View style={styles.gridRow}>
                <Pressable
                  onPress={handleCapturePhoto}
                  accessibilityRole="button"
                  accessibilityLabel="Take Meal Photo"
                  style={[styles.photoActionBtn, FLOATING_BORDER]}
                >
                  <Ionicons name="camera-outline" size={18} color={COLORS.coral} />
                  <Text style={styles.photoActionText}>Take Photo</Text>
                </Pressable>
                <Pressable
                  onPress={handlePickFromGallery}
                  accessibilityRole="button"
                  accessibilityLabel="Choose Meal Photo from Gallery"
                  style={[styles.photoActionBtn, FLOATING_BORDER]}
                >
                  <Ionicons name="images-outline" size={18} color={COLORS.coral} />
                  <Text style={styles.photoActionText}>Gallery</Text>
                </Pressable>
              </View>

              {selectedPhoto?.uri ? (
                <View style={styles.photoPreviewBox}>
                  <Image
                    source={{ uri: selectedPhoto.uri }}
                    style={styles.photoPreviewImg}
                    resizeMode="cover"
                    accessibilityLabel="Selected meal photo preview"
                  />
                  <View style={styles.photoPreviewActions}>
                    <Pressable
                      onPress={handlePickFromGallery}
                      accessibilityRole="button"
                      accessibilityLabel="Change selected meal photo"
                      style={[styles.photoActionBtn, FLOATING_BORDER]}
                    >
                      <Ionicons name="swap-horizontal-outline" size={16} color={COLORS.coral} />
                      <Text style={styles.photoActionText}>Change</Text>
                    </Pressable>
                    <Pressable
                      onPress={() => {
                        setSelectedPhoto(null);
                        setScannedItems([]);
                        setPhotoError('');
                        setPhotoSource('');
                      }}
                      accessibilityRole="button"
                      accessibilityLabel="Remove selected meal photo"
                      style={[styles.photoActionBtn, FLOATING_BORDER]}
                    >
                      <Ionicons name="trash-outline" size={16} color={COLORS.danger} />
                      <Text style={[styles.photoActionText, { color: COLORS.danger }]}>Remove</Text>
                    </Pressable>
                  </View>
                </View>
              ) : null}

              <NeuInput
                value={mealHint}
                onChangeText={setMealHint}
                placeholder="Optional meal hint (e.g. chicken biryani, raita)"
                accessibilityLabel="Meal photo description hint"
              />

              {photoError ? <Text style={styles.errorText}>{photoError}</Text> : null}

              <GradientPillButton
                title="Analyze Meal"
                onPress={handleAnalyzeMeal}
                loading={analyzingPhoto}
                loadingLabel="Analyzing..."
              />
              <Text style={styles.subtitle}>
                Meal photos &amp; hints may be processed via NVIDIA NIM AI strictly for macro estimation.
              </Text>
            </FloatingCard>

            {scannedItems.length > 0 ? (
              <>
                <HeroFloatingCard style={styles.resultCard}>
                  <Text style={styles.resultEyebrow}>
                    {photoSource === 'vision' ? 'AI Vision Estimate' : 'Indian Meal Match'} · {scannedItems.length} items
                  </Text>
                  <View style={styles.macroGrid}>
                    <View style={styles.macroBox}>
                      <Text style={styles.macroVal}>{scannedTotals.calories}</Text>
                      <Text style={styles.macroLbl}>kcal</Text>
                    </View>
                    <View style={styles.macroBox}>
                      <Text style={[styles.macroVal, { color: COLORS.coral }]}>{scannedTotals.protein}g</Text>
                      <Text style={styles.macroLbl}>Protein</Text>
                    </View>
                    <View style={styles.macroBox}>
                      <Text style={[styles.macroVal, { color: COLORS.amber }]}>{scannedTotals.carbs}g</Text>
                      <Text style={styles.macroLbl}>Carbs</Text>
                    </View>
                    <View style={styles.macroBox}>
                      <Text style={styles.macroVal}>{scannedTotals.fat}g</Text>
                      <Text style={styles.macroLbl}>Fat</Text>
                    </View>
                  </View>
                </HeroFloatingCard>

                {scannedItems.map((item) => {
                  const presets = getPortionPresetsForItem(item);
                  const subtitlePortion = formatPortionBadge(item.portionLabel, item.grams);
                  return (
                    <FloatingCard key={item._key} style={styles.dishCard}>
                      <View style={styles.dishHeader}>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.dishName}>{item.name}</Text>
                          <Text style={styles.dishMeta}>
                            {subtitlePortion} · {item.calories} kcal · P {item.protein}g · C {item.carbs}g · F {item.fat}g
                          </Text>
                        </View>
                        <Pressable
                          onPress={() => handleRemoveScannedItem(item._key)}
                          accessibilityRole="button"
                          accessibilityLabel={`Remove ${item.name}`}
                          style={styles.removeDishBtn}
                        >
                          <Ionicons name="trash-outline" size={16} color={COLORS.coral} />
                        </Pressable>
                      </View>

                      <View style={styles.pillWrapRow}>
                        {presets.map((portion) => {
                          const selected = item.selectedPresetKey === portion.key;
                          return (
                            <Pressable
                              key={portion.key}
                              onPress={() => handleChangeScannedPortion(item._key, portion)}
                              accessibilityRole="button"
                              accessibilityState={{ selected }}
                              accessibilityLabel={`${item.name} portion ${portion.label}`}
                              style={[
                                styles.pillBtn,
                                selected ? styles.pillBtnNavy : [styles.pillBtnLight, FLOATING_BORDER],
                              ]}
                            >
                              <Text
                                style={[
                                  selected ? styles.pillTextDark : styles.pillTextLight,
                                  styles.pillLabelWrap,
                                ]}
                                numberOfLines={2}
                                adjustsFontSizeToFit
                                minimumFontScale={0.85}
                              >
                                {portion.label}
                              </Text>
                            </Pressable>
                          );
                        })}
                      </View>
                    </FloatingCard>
                  );
                })}

                <GradientPillButton
                  title={`Log All Items to ${mealName}`}
                  onPress={handleLogAllItems}
                  loading={loggingAll}
                  loadingLabel="Logging..."
                />
              </>
            ) : null}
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
    width: '100%',
    maxWidth: 1440,
    alignSelf: 'center',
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
  mealCard: {
    gap: 8,
    paddingVertical: 12,
  },
  sectionCard: {
    gap: 12,
  },
  sectionLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.textMuted,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: COLORS.textPrimary,
  },
  pillWrapRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  pillBtn: {
    minWidth: 48,
    minHeight: 48,
    borderRadius: RADII.pill,
    paddingHorizontal: 14,
    paddingVertical: 8,
    justifyContent: 'center',
    alignItems: 'center',
  },
  pillLabelWrap: {
    textAlign: 'center',
    flexShrink: 1,
  },
  pillBtnNavy: {
    backgroundColor: COLORS.navy,
  },
  pillBtnLight: {
    backgroundColor: COLORS.inset,
  },
  pillTextDark: {
    color: COLORS.textOnNavy,
    fontSize: 12,
    fontWeight: '700',
  },
  pillTextLight: {
    color: COLORS.textPrimary,
    fontSize: 12,
    fontWeight: '600',
  },
  errorText: {
    color: COLORS.danger,
    fontSize: 13,
    fontWeight: '600',
  },
  resultCard: {
    gap: 12,
  },
  resultEyebrow: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.amber,
  },
  macroGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  macroBox: {
    flex: 1,
    minWidth: 68,
    backgroundColor: COLORS.navySecondary,
    borderRadius: RADII.sm,
    paddingVertical: 10,
    paddingHorizontal: 6,
    alignItems: 'center',
  },
  macroVal: {
    fontSize: 16,
    fontWeight: '800',
    color: COLORS.textOnNavy,
    ...TABULAR_NUMS,
  },
  macroLbl: {
    fontSize: 11,
    color: COLORS.textMutedOnNavy,
    marginTop: 2,
  },
  gridRow: {
    flexDirection: 'row',
    gap: 10,
  },
  photoActionBtn: {
    flex: 1,
    minWidth: 48,
    minHeight: 48,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.inset,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 12,
  },
  photoActionText: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  photoPreviewBox: {
    gap: 10,
  },
  photoPreviewImg: {
    width: '100%',
    height: 180,
    borderRadius: RADII.md,
    backgroundColor: COLORS.inset,
  },
  photoPreviewActions: {
    flexDirection: 'row',
    gap: 10,
  },
  dishCard: {
    gap: 10,
  },
  dishHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  dishName: {
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  dishMeta: {
    fontSize: 12,
    color: COLORS.textMuted,
    marginTop: 2,
    ...TABULAR_NUMS,
  },
  removeDishBtn: {
    minWidth: 48,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
