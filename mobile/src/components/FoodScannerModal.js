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
import { LinearGradient } from 'expo-linear-gradient';
import * as ImagePicker from 'expo-image-picker';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { apiFetch, ensureGuestSession } from '../config/api';
import { getLocalDateKey } from '../utils/dateUtils';
import { OFFLINE_INDIAN_FOODS } from '../utils/offlineFoods';
import { getCachedBarcode, saveCachedBarcode } from '../utils/storage';
import {
  FloatingCard,
  GradientPillButton,
  HeroFloatingCard,
  InsetRow,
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
const BARCODE_MULTIPLIERS = [
  { key: '0.5x', label: '0.5x', factor: 0.5 },
  { key: '1x', label: '1x', factor: 1 },
  { key: '1.5x', label: '1.5x', factor: 1.5 },
  { key: '2x', label: '2x', factor: 2 },
  { key: '100g', label: '100 g', grams: 100 },
];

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

function parseServingGrams(raw) {
  if (typeof raw === 'number' && Number.isFinite(raw) && raw > 0) return raw;
  const str = String(raw || '');
  const match = str.match(/(\d+(?:\.\d+)?)\s*(g|ml)/i);
  if (match) {
    const val = Number(match[1]);
    if (Number.isFinite(val) && val > 0) return val;
  }
  const num = Number(str);
  return Number.isFinite(num) && num > 0 ? num : 100;
}

async function lookupOpenFoodFactsDirect(code) {
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), 8000) : null;
  try {
    const resp = await fetch(
      `https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(code)}.json`,
      {
        method: 'GET',
        headers: { Accept: 'application/json' },
        signal: controller ? controller.signal : undefined,
      }
    );
    if (!resp.ok) {
      if (resp.status === 404) return { notFound: true };
      return null;
    }
    const json = await resp.json();
    if (!json || json.status !== 1 || !json.product) {
      return { notFound: true };
    }
    const p = json.product;
    const n = p.nutriments || {};
    const kcalRaw =
      n['energy-kcal_100g'] ??
      n['energy-kcal'] ??
      (Number.isFinite(Number(n.energy_100g)) ? Number(n.energy_100g) / 4.184 : 0);
    const product = {
      id: 0,
      name: (p.product_name || p.product_name_en || p.brands || `Product ${code}`).trim(),
      brand: (p.brands || '').trim(),
      barcode: code,
      caloriesPer100g: Math.max(0, Math.round(Number(kcalRaw) || 0)),
      proteinPer100g: Math.max(0, Math.round(Number(n.proteins_100g ?? n.proteins ?? 0) || 0)),
      carbsPer100g: Math.max(0, Math.round(Number(n.carbohydrates_100g ?? n.carbohydrates ?? 0) || 0)),
      fatPer100g: Math.max(0, Math.round(Number(n.fat_100g ?? n.fat ?? 0) || 0)),
      servingSizeDefault: parseServingGrams(p.serving_quantity || p.serving_size),
      category: 'openfoodfacts',
      source: 'openfoodfacts',
      isExternal: true,
      cached: true,
    };
    return { product };
  } finally {
    if (timer) clearTimeout(timer);
  }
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
  initialMode = 'barcode',
  defaultMeal = 'Lunch',
  onClose,
  onLogged,
  onOfflineLog,
}) {
  const insets = useSafeAreaInsets();
  const today = getLocalDateKey();
  const [mode, setMode] = useState(initialMode);
  const [mealName, setMealName] = useState(defaultMeal || 'Lunch');
  const [cameraPermission, requestCameraPermission] = useCameraPermissions();

  // Barcode state
  const [barcodeInput, setBarcodeInput] = useState('');
  const [scanningActive, setScanningActive] = useState(false);
  const [lookingUp, setLookingUp] = useState(false);
  const [barcodeProduct, setBarcodeProduct] = useState(null);
  const [notFoundBarcode, setNotFoundBarcode] = useState('');
  const [barcodeError, setBarcodeError] = useState('');
  const [portionMultiplier, setPortionMultiplier] = useState('1x');
  const [customBarcodeGrams, setCustomBarcodeGrams] = useState('');
  const [loggingBarcode, setLoggingBarcode] = useState(false);

  // Manual entry fallback for unknown barcode
  const [manualName, setManualName] = useState('');
  const [manualCal, setManualCal] = useState('');
  const [manualPro, setManualPro] = useState('');
  const [manualCarb, setManualCarb] = useState('');
  const [manualFat, setManualFat] = useState('');

  // Snap Meal photo state
  const [selectedPhoto, setSelectedPhoto] = useState(null);
  const [mealHint, setMealHint] = useState('');
  const [analyzingPhoto, setAnalyzingPhoto] = useState(false);
  const [photoError, setPhotoError] = useState('');
  const [photoSource, setPhotoSource] = useState('');
  const [scannedItems, setScannedItems] = useState([]);
  const [loggingAll, setLoggingAll] = useState(false);

  useEffect(() => {
    if (visible) {
      setMode(initialMode || 'barcode');
      setMealName(defaultMeal || 'Lunch');
      setBarcodeError('');
      setPhotoError('');
      setScanningActive(Platform.OS !== 'web');
    } else {
      setSelectedPhoto(null);
      setScannedItems([]);
      setPhotoError('');
      setPhotoSource('');
    }
  }, [visible, initialMode, defaultMeal]);

  const effectiveBarcodeGrams = useMemo(() => {
    if (customBarcodeGrams.trim()) {
      const parsed = Number(customBarcodeGrams);
      if (Number.isFinite(parsed) && parsed > 0) return parsed;
    }
    const baseServing = Number(barcodeProduct?.servingSizeDefault) > 0
      ? Number(barcodeProduct.servingSizeDefault)
      : 100;
    const found = BARCODE_MULTIPLIERS.find((m) => m.key === portionMultiplier);
    if (found?.grams) return found.grams;
    if (found?.factor) return Math.round(baseServing * found.factor * 10) / 10;
    return baseServing;
  }, [barcodeProduct, portionMultiplier, customBarcodeGrams]);

  const handleLookupBarcode = async (rawCode) => {
    Keyboard.dismiss();
    const code = (rawCode !== undefined ? String(rawCode) : barcodeInput).trim();
    if (lookingUp) return;
    setBarcodeError('');
    setNotFoundBarcode('');
    setBarcodeProduct(null);

    if (!/^[A-Za-z0-9\-]{4,32}$/.test(code)) {
      setBarcodeError('Enter a valid barcode (4–32 digits or letters).');
      return;
    }

    setBarcodeInput(code);
    setScanningActive(false);
    setLookingUp(true);
    try {
      await ensureGuestSession();
      const data = await apiFetch(`/foods/barcode/${encodeURIComponent(code)}`, {
        timeoutMs: 6000,
      });
      await saveCachedBarcode(code, data).catch(() => {});
      setBarcodeProduct(data);
      setPortionMultiplier('1x');
      setCustomBarcodeGrams('');
    } catch (err) {
      if (err?.status === 404) {
        setNotFoundBarcode(code);
        setManualName('');
        setManualCal('');
        setManualPro('');
        setManualCarb('');
        setManualFat('');
        return;
      }

      const cached = await getCachedBarcode(code).catch(() => null);
      if (cached) {
        setBarcodeProduct(cached);
        setPortionMultiplier('1x');
        setCustomBarcodeGrams('');
        return;
      }

      try {
        const direct = await lookupOpenFoodFactsDirect(code);
        if (direct?.product) {
          await saveCachedBarcode(code, direct.product).catch(() => {});
          setBarcodeProduct(direct.product);
          setPortionMultiplier('1x');
          setCustomBarcodeGrams('');
          return;
        }
        if (direct?.notFound) {
          setNotFoundBarcode(code);
          setManualName('');
          setManualCal('');
          setManualPro('');
          setManualCarb('');
          setManualFat('');
          return;
        }
      } catch {
        // Direct Open Food Facts also unreachable (completely offline)
      }

      setBarcodeError('Offline and barcode is not cached yet. Enter macros manually below or retry on 5G.');
    } finally {
      setLookingUp(false);
    }
  };

  const handleBarcodeScanned = ({ data }) => {
    if (!scanningActive || lookingUp || !data) return;
    handleLookupBarcode(data);
  };

  const handleLogBarcodeProduct = async () => {
    if (!barcodeProduct || loggingBarcode) return;
    setLoggingBarcode(true);
    setBarcodeError('');
    const grams = Math.max(1, effectiveBarcodeGrams);
    try {
      await ensureGuestSession();
      const payload = barcodeProduct.id > 0
        ? {
            foodItemId: barcodeProduct.id,
            mealName,
            portionSize: grams,
            date: today,
          }
        : {
            externalFood: {
              name: barcodeProduct.name,
              caloriesPer100g: barcodeProduct.caloriesPer100g || 0,
              proteinPer100g: barcodeProduct.proteinPer100g || 0,
              carbsPer100g: barcodeProduct.carbsPer100g || 0,
              fatPer100g: barcodeProduct.fatPer100g || 0,
              category: barcodeProduct.category || 'openfoodfacts',
              servingSizeDefault: barcodeProduct.servingSizeDefault || 100,
            },
            mealName,
            portionSize: grams,
            date: today,
          };

      await apiFetch('/nutrition/logs', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      if (onLogged) onLogged();
      onClose();
    } catch {
      if (onOfflineLog) {
        onOfflineLog({ ...barcodeProduct, mealName, portionSize: grams });
      }
      onClose();
    } finally {
      setLoggingBarcode(false);
    }
  };

  const handleSaveManualBarcode = async () => {
    if (loggingBarcode) return;
    const trimmed = manualName.trim();
    if (trimmed.length < 2) {
      setBarcodeError('Enter a product name (at least 2 characters).');
      return;
    }

    setLoggingBarcode(true);
    setBarcodeError('');
    const cal = Math.max(0, Math.round(Number(manualCal) || 0));
    const pro = Math.max(0, Math.round(Number(manualPro) || 0));
    const carb = Math.max(0, Math.round(Number(manualCarb) || 0));
    const fat = Math.max(0, Math.round(Number(manualFat) || 0));

    try {
      await ensureGuestSession();
      const created = await apiFetch('/foods/custom', {
        method: 'POST',
        body: JSON.stringify({
          name: trimmed,
          barcode: notFoundBarcode,
          category: 'ingredient',
          caloriesPer100g: cal,
          proteinPer100g: pro,
          carbsPer100g: carb,
          fatPer100g: fat,
          servingSizeDefault: 100,
          isVegetarian: true,
        }),
      });
      await saveCachedBarcode(notFoundBarcode, created).catch(() => {});
      await apiFetch('/nutrition/logs', {
        method: 'POST',
        body: JSON.stringify({
          foodItemId: created.id,
          mealName,
          portionSize: 100,
          date: today,
        }),
      });
      if (onLogged) onLogged();
      onClose();
    } catch (err) {
      if (err?.status && err.status < 500) {
        setBarcodeError(err?.message || 'Could not save barcode item.');
        return;
      }
      const offlineEntry = {
        id: 0,
        name: trimmed,
        barcode: notFoundBarcode,
        category: 'ingredient',
        caloriesPer100g: cal,
        proteinPer100g: pro,
        carbsPer100g: carb,
        fatPer100g: fat,
        servingSizeDefault: 100,
        isExternal: true,
        source: 'offline',
      };
      await saveCachedBarcode(notFoundBarcode, offlineEntry).catch(() => {});
      if (onOfflineLog) {
        onOfflineLog({ ...offlineEntry, mealName, portionSize: 100 });
      }
      onClose();
    } finally {
      setLoggingBarcode(false);
    }
  };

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

  const barcodeScale = effectiveBarcodeGrams / 100;
  const barcodeCalories = Math.round((barcodeProduct?.caloriesPer100g || 0) * barcodeScale);
  const barcodeProtein = Math.round((barcodeProduct?.proteinPer100g || 0) * barcodeScale);
  const barcodeCarbs = Math.round((barcodeProduct?.carbsPer100g || 0) * barcodeScale);
  const barcodeFat = Math.round((barcodeProduct?.fatPer100g || 0) * barcodeScale);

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
                <Text style={styles.title}>Food Macro Scanner</Text>
                <Text style={styles.subtitle}>
                  Scan product barcodes or snap Indian &amp; global meals
                </Text>
              </View>
              <NeuCircleButton
                onPress={onClose}
                accessibilityLabel="Close Food Macro Scanner"
                icon={<Ionicons name="close" size={20} color={COLORS.coral} />}
              />
            </View>

            <View style={[styles.modeBar, FLOATING_BORDER]}>
              {[
                { key: 'barcode', label: 'Barcode Scan', icon: 'barcode-outline' },
                { key: 'photo', label: 'Snap Meal', icon: 'camera-outline' },
              ].map((tab) => {
                const active = mode === tab.key;
                return (
                  <Pressable
                    key={tab.key}
                    onPress={() => setMode(tab.key)}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                    accessibilityLabel={tab.label}
                    style={styles.modeTab}
                  >
                    {active ? (
                      <LinearGradient
                        colors={COLORS.gradient}
                        start={{ x: 0, y: 0.5 }}
                        end={{ x: 1, y: 0.5 }}
                        style={styles.modeTabActive}
                      >
                        <Ionicons name={tab.icon} size={16} color={COLORS.textOnNavy} />
                        <Text style={styles.modeTextActive}>{tab.label}</Text>
                      </LinearGradient>
                    ) : (
                      <View style={styles.modeTabInactive}>
                        <Ionicons name={tab.icon} size={16} color={COLORS.textMuted} />
                        <Text style={styles.modeTextInactive}>{tab.label}</Text>
                      </View>
                    )}
                  </Pressable>
                );
              })}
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

            {mode === 'barcode' ? (
              <>
                {Platform.OS !== 'web' ? (
                  <HeroFloatingCard style={styles.cameraCard}>
                    {cameraPermission?.granted ? (
                      scanningActive ? (
                        <View style={styles.cameraBoxWrap}>
                          <CameraView
                            style={styles.cameraBox}
                            facing="back"
                            barcodeScannerSettings={{
                              barcodeTypes: ['ean13', 'ean8', 'upc_a', 'upc_e', 'code128'],
                            }}
                            onBarcodeScanned={handleBarcodeScanned}
                          />
                          <Pressable
                            onPress={() => setScanningActive(false)}
                            accessibilityRole="button"
                            accessibilityLabel="Pause barcode camera"
                            style={styles.pauseCamBtn}
                          >
                            <Text style={styles.pauseCamText}>Pause Camera</Text>
                          </Pressable>
                        </View>
                      ) : (
                        <GradientPillButton
                          title="Resume Live Barcode Scan"
                          onPress={() => setScanningActive(true)}
                        />
                      )
                    ) : (
                      <View style={styles.permBox}>
                        <Text style={styles.permText}>
                          Enable camera access for live barcode scanning, or enter the code below.
                        </Text>
                        <GradientPillButton
                          title="Enable Camera Scanner"
                          onPress={() => {
                            if (requestCameraPermission) requestCameraPermission();
                          }}
                        />
                      </View>
                    )}
                  </HeroFloatingCard>
                ) : null}

                <FloatingCard style={styles.sectionCard}>
                  <Text style={styles.sectionTitle}>Lookup Barcode</Text>
                  <NeuInput
                    value={barcodeInput}
                    onChangeText={setBarcodeInput}
                    placeholder="Enter barcode (e.g. 8901063010123)"
                    keyboardType="number-pad"
                    accessibilityLabel="Barcode number input"
                    leftElement={<Ionicons name="barcode-outline" size={18} color={COLORS.coral} />}
                  />
                  {barcodeError ? <Text style={styles.errorText}>{barcodeError}</Text> : null}
                  <GradientPillButton
                    title="Lookup Barcode"
                    onPress={() => handleLookupBarcode()}
                    loading={lookingUp}
                    loadingLabel="Searching..."
                  />
                </FloatingCard>

                {barcodeProduct ? (
                  <HeroFloatingCard style={styles.resultCard}>
                    <View style={styles.resultTopRow}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.resultEyebrow}>
                          {barcodeProduct.cached ? 'Cached in SQLite' : 'Open Food Facts Match'}
                        </Text>
                        <Text style={styles.resultTitle}>{barcodeProduct.name}</Text>
                        {barcodeProduct.brand ? (
                          <Text style={styles.resultSub}>{barcodeProduct.brand}</Text>
                        ) : null}
                      </View>
                    </View>

                    <Text style={styles.navySubLabel}>Portion Multiplier</Text>
                    <View style={styles.pillWrapRow}>
                      {BARCODE_MULTIPLIERS.map((opt) => {
                        const selected = !customBarcodeGrams.trim() && portionMultiplier === opt.key;
                        return (
                          <Pressable
                            key={opt.key}
                            onPress={() => {
                              setCustomBarcodeGrams('');
                              setPortionMultiplier(opt.key);
                            }}
                            accessibilityRole="button"
                            accessibilityState={{ selected }}
                            accessibilityLabel={`Barcode portion ${opt.label}`}
                            style={[
                              styles.pillBtn,
                              selected ? styles.pillBtnCoral : styles.pillBtnDarkSurface,
                            ]}
                          >
                            <Text
                              style={[styles.pillTextDark, styles.pillLabelWrap]}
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

                    <NeuInput
                      variant="navy"
                      value={customBarcodeGrams}
                      onChangeText={(txt) => setCustomBarcodeGrams(txt.replace(/[^0-9.]/g, ''))}
                      placeholder={`Custom grams (current: ${effectiveBarcodeGrams}g)`}
                      keyboardType="numeric"
                      accessibilityLabel="Custom scanned product grams"
                    />

                    <View style={styles.macroGrid}>
                      <View style={styles.macroBox}>
                        <Text style={styles.macroVal}>{barcodeCalories}</Text>
                        <Text style={styles.macroLbl}>kcal</Text>
                      </View>
                      <View style={styles.macroBox}>
                        <Text style={[styles.macroVal, { color: COLORS.coral }]}>{barcodeProtein}g</Text>
                        <Text style={styles.macroLbl}>Protein</Text>
                      </View>
                      <View style={styles.macroBox}>
                        <Text style={[styles.macroVal, { color: COLORS.amber }]}>{barcodeCarbs}g</Text>
                        <Text style={styles.macroLbl}>Carbs</Text>
                      </View>
                      <View style={styles.macroBox}>
                        <Text style={styles.macroVal}>{barcodeFat}g</Text>
                        <Text style={styles.macroLbl}>Fat</Text>
                      </View>
                    </View>

                    <GradientPillButton
                      title={`Log to ${mealName}`}
                      onPress={handleLogBarcodeProduct}
                      loading={loggingBarcode}
                    />
                  </HeroFloatingCard>
                ) : null}

                {notFoundBarcode ? (
                  <FloatingCard style={styles.sectionCard}>
                    <Text style={styles.sectionTitle}>Barcode {notFoundBarcode} Not Found</Text>
                    <Text style={styles.subtitle}>
                      Enter nutrition details per 100g once to save and log it cleanly:
                    </Text>
                    <NeuInput
                      value={manualName}
                      onChangeText={setManualName}
                      placeholder="Product Name"
                      accessibilityLabel="Manual barcode food name"
                    />
                    <View style={styles.gridRow}>
                      <NeuInput
                        value={manualCal}
                        onChangeText={setManualCal}
                        placeholder="kcal / 100g"
                        keyboardType="numeric"
                        style={{ flex: 1 }}
                        accessibilityLabel="Manual barcode calories"
                      />
                      <NeuInput
                        value={manualPro}
                        onChangeText={setManualPro}
                        placeholder="Protein g"
                        keyboardType="numeric"
                        style={{ flex: 1 }}
                        accessibilityLabel="Manual barcode protein"
                      />
                    </View>
                    <View style={styles.gridRow}>
                      <NeuInput
                        value={manualCarb}
                        onChangeText={setManualCarb}
                        placeholder="Carbs g"
                        keyboardType="numeric"
                        style={{ flex: 1 }}
                        accessibilityLabel="Manual barcode carbs"
                      />
                      <NeuInput
                        value={manualFat}
                        onChangeText={setManualFat}
                        placeholder="Fat g"
                        keyboardType="numeric"
                        style={{ flex: 1 }}
                        accessibilityLabel="Manual barcode fat"
                      />
                    </View>
                    <GradientPillButton
                      title={`Save & Log to ${mealName}`}
                      onPress={handleSaveManualBarcode}
                      loading={loggingBarcode}
                    />
                  </FloatingCard>
                ) : null}
              </>
            ) : (
              <>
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
              </>
            )}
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
  modeBar: {
    flexDirection: 'row',
    backgroundColor: COLORS.surface,
    borderRadius: RADII.pill,
    padding: 4,
    gap: 4,
  },
  modeTab: {
    flex: 1,
    minWidth: 48,
    minHeight: 48,
    borderRadius: RADII.pill,
    overflow: 'hidden',
  },
  modeTabActive: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderRadius: RADII.pill,
    paddingHorizontal: 12,
  },
  modeTabInactive: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 12,
  },
  modeTextActive: {
    color: COLORS.textOnNavy,
    fontSize: 13,
    fontWeight: '700',
  },
  modeTextInactive: {
    color: COLORS.textMuted,
    fontSize: 13,
    fontWeight: '700',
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
  pillRow: {
    gap: 8,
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
  pillBtnCoral: {
    backgroundColor: COLORS.coral,
  },
  pillBtnDarkSurface: {
    backgroundColor: COLORS.navySecondary,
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
  cameraCard: {
    gap: 12,
  },
  cameraBoxWrap: {
    borderRadius: RADII.md,
    overflow: 'hidden',
    gap: 10,
  },
  cameraBox: {
    width: '100%',
    height: 220,
    borderRadius: RADII.md,
  },
  pauseCamBtn: {
    minHeight: 48,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.navySecondary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pauseCamText: {
    color: COLORS.textOnNavy,
    fontSize: 13,
    fontWeight: '700',
  },
  permBox: {
    gap: 10,
  },
  permText: {
    color: COLORS.textMutedOnNavy,
    fontSize: 13,
    lineHeight: 18,
  },
  errorText: {
    color: COLORS.danger,
    fontSize: 13,
    fontWeight: '600',
  },
  resultCard: {
    gap: 12,
  },
  resultTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  resultEyebrow: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.amber,
  },
  resultTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: COLORS.textOnNavy,
    marginTop: 2,
  },
  resultSub: {
    fontSize: 12,
    color: COLORS.textMutedOnNavy,
    marginTop: 2,
  },
  navySubLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.textMutedOnNavy,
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
