import React, { useState } from 'react';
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
import {
  FloatingCard,
  GradientPillButton,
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
} from '../theme/tokens';

const FOOD_CATEGORIES = [
  { key: 'ingredient', label: 'Ingredient' },
  { key: 'protein', label: 'Protein' },
  { key: 'indian', label: 'Indian Meal' },
  { key: 'carb', label: 'Carbs' },
  { key: 'fat', label: 'Fats & Oil' },
  { key: 'dairy', label: 'Dairy' },
  { key: 'vegetable', label: 'Vegetable' },
  { key: 'fruit', label: 'Fruit' },
];

export default function CustomFoodModal({ visible, onClose, onSaved }) {
  const [name, setName] = useState('');
  const [category, setCategory] = useState('ingredient');
  const [calories, setCalories] = useState('');
  const [protein, setProtein] = useState('');
  const [carbs, setCarbs] = useState('');
  const [fat, setFat] = useState('');
  const [servingSize, setServingSize] = useState('100');
  const [isVegetarian, setIsVegetarian] = useState(true);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const handleSave = async () => {
    if (saving) return;
    setErrorMsg('');
    const trimmed = name.trim();
    if (trimmed.length < 2) {
      setErrorMsg('Enter a valid food or ingredient name.');
      return;
    }

    const calNum = Math.round(Number(calories) || 0);
    const proNum = Math.round(Number(protein) || 0);
    const carbNum = Math.round(Number(carbs) || 0);
    const fatNum = Math.round(Number(fat) || 0);
    const srvNum = Math.max(1, Number(servingSize) || 100);

    if (calNum < 0 || proNum < 0 || carbNum < 0 || fatNum < 0) {
      setErrorMsg('Macro values must be non-negative.');
      return;
    }

    setSaving(true);
    try {
      const created = await apiFetch('/foods/custom', {
        method: 'POST',
        body: JSON.stringify({
          name: trimmed,
          category,
          caloriesPer100g: calNum,
          proteinPer100g: proNum,
          carbsPer100g: carbNum,
          fatPer100g: fatNum,
          servingSizeDefault: srvNum,
          isVegetarian,
          isVegan: false,
        }),
      });
      setName('');
      setCalories('');
      setProtein('');
      setCarbs('');
      setFat('');
      setServingSize('100');
      if (onSaved) onSaved(created);
      onClose();
    } catch (err) {
      setErrorMsg(
        err?.status === 401
          ? 'Sign in on Profile first to save custom foods.'
          : err?.message || 'Could not save custom food.'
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
        <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
          <View style={styles.headerRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.title}>Add Custom Food</Text>
              <Text style={styles.subtitle}>
                Save any packaged food or raw cooking ingredient (per 100g)
              </Text>
            </View>
            <NeuCircleButton
              onPress={onClose}
              accessibilityLabel="Close custom food modal"
              icon={<Ionicons name="close" size={20} color={COLORS.coral} />}
            />
          </View>

          <FloatingCard style={styles.card}>
            {errorMsg ? <Text style={styles.errorText}>{errorMsg}</Text> : null}

            <Text style={styles.label}>Food or Ingredient Name</Text>
            <NeuInput
              value={name}
              onChangeText={setName}
              placeholder="e.g. Air-Fried Chicken Breast or Desi Masala"
            />

            <Text style={styles.label}>Category</Text>
            <View style={styles.chipWrap}>
              {FOOD_CATEGORIES.map((cat) => {
                const active = category === cat.key;
                return (
                  <Pressable
                    key={cat.key}
                    onPress={() => setCategory(cat.key)}
                    accessibilityRole="button"
                    style={[
                      styles.catChip,
                      active ? styles.catChipActive : [styles.catChipInactive, FLOATING_BORDER],
                    ]}
                  >
                    <Text style={active ? styles.catTextActive : styles.catTextInactive}>
                      {cat.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <View style={styles.twoCol}>
              <View style={{ flex: 1, gap: 4 }}>
                <Text style={styles.label}>Calories / 100g</Text>
                <NeuInput
                  value={calories}
                  onChangeText={setCalories}
                  keyboardType="numeric"
                  placeholder="165"
                  accessibilityLabel="Calories per 100g"
                />
              </View>
              <View style={{ flex: 1, gap: 4 }}>
                <Text style={styles.label}>Protein (g / 100g)</Text>
                <NeuInput
                  value={protein}
                  onChangeText={setProtein}
                  keyboardType="numeric"
                  placeholder="31"
                  accessibilityLabel="Protein per 100g"
                />
              </View>
            </View>

            <View style={styles.twoCol}>
              <View style={{ flex: 1, gap: 4 }}>
                <Text style={styles.label}>Carbs (g / 100g)</Text>
                <NeuInput
                  value={carbs}
                  onChangeText={setCarbs}
                  keyboardType="numeric"
                  placeholder="0"
                  accessibilityLabel="Carbs per 100g"
                />
              </View>
              <View style={{ flex: 1, gap: 4 }}>
                <Text style={styles.label}>Fat (g / 100g)</Text>
                <NeuInput
                  value={fat}
                  onChangeText={setFat}
                  keyboardType="numeric"
                  placeholder="4"
                  accessibilityLabel="Fat per 100g"
                />
              </View>
            </View>

            <Text style={styles.label}>Default Serving Size (grams)</Text>
            <NeuInput
              value={servingSize}
              onChangeText={setServingSize}
              keyboardType="numeric"
              placeholder="100"
            />

            <View style={styles.toggleRow}>
              <Text style={styles.label}>Vegetarian</Text>
              <NeuToggle
                value={isVegetarian}
                onValueChange={setIsVegetarian}
                accessibilityLabel="Toggle vegetarian"
              />
            </View>

            <GradientPillButton
              title="Save Custom Food"
              onPress={handleSave}
              loading={saving}
              style={{ marginTop: 6 }}
            />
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
  card: {
    gap: 10,
  },
  label: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  errorText: {
    color: COLORS.danger,
    fontSize: 13,
    fontWeight: '600',
  },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  catChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: RADII.pill,
  },
  catChipActive: {
    backgroundColor: COLORS.navy,
  },
  catChipInactive: {
    backgroundColor: COLORS.inset,
  },
  catTextActive: {
    color: COLORS.textOnNavy,
    fontSize: 12,
    fontWeight: '700',
  },
  catTextInactive: {
    color: COLORS.textPrimary,
    fontSize: 12,
    fontWeight: '600',
  },
  twoCol: {
    flexDirection: 'row',
    gap: GRID_GAP,
  },
  toggleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 4,
  },
});
