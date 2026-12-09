export const ACTIVITY_LEVELS = [
  {
    id: 'sedentary',
    label: 'Sedentary',
    multiplier: 1.2,
    description: 'Desk work, minimal structured exercise',
  },
  {
    id: 'light',
    label: 'Lightly Active',
    multiplier: 1.375,
    description: '1-3 workouts/week + light daily movement',
  },
  {
    id: 'moderate',
    label: 'Moderately Active',
    multiplier: 1.55,
    description: '3-5 workouts/week + daily steps',
  },
  {
    id: 'very_active',
    label: 'Very Active',
    multiplier: 1.725,
    description: '6-7 intense training sessions/week',
  },
];

export const FITNESS_GOALS = [
  {
    id: 'lose',
    label: 'Weight Loss',
    delta: -500,
    proteinPerKg: 2.0,
    summary: 'TDEE - 500 kcal, high protein to spare lean muscle',
  },
  {
    id: 'gain',
    label: 'Weight Gain / Lean Bulk',
    delta: 300,
    proteinPerKg: 1.8,
    summary: 'TDEE + 300 kcal surplus for steady muscle growth',
  },
  {
    id: 'recomp',
    label: 'Body Recomposition / Maintain',
    delta: -200,
    proteinPerKg: 2.0,
    summary: 'TDEE - 200 kcal with high protein for lean recomp',
  },
];

export const PREFERENCE_CHIPS = [
  'High-Protein Indian',
  'Vegetarian',
  'Eggetarian',
  'Non-Veg',
  'No Soya',
  'No Dairy/Curd',
  '5-Day Gym Split',
  'Home Workouts',
];

export function calculateBMI(weightKg, heightCm) {
  const w = Number(weightKg);
  const hM = Number(heightCm) / 100;
  if (!w || !hM || hM <= 0) return 0;
  return Number((w / (hM * hM)).toFixed(1));
}

export function getBMICategory(bmi) {
  if (!bmi || bmi <= 0) return 'Unknown';
  if (bmi < 18.5) return 'Underweight';
  if (bmi < 25) return 'Normal';
  if (bmi < 30) return 'Overweight';
  return 'Obese';
}

export function calculateBMR({ weightKg, heightCm, age, gender }) {
  const w = Math.max(30, Number(weightKg) || 70);
  const h = Math.max(100, Number(heightCm) || 170);
  const a = Math.max(13, Math.min(100, Number(age) || 26));
  const genderOffset = gender === 'Female' ? -161 : 5;
  return Math.round(10 * w + 6.25 * h - 5 * a + genderOffset);
}

export function calculateNutritionPlan(input) {
  const heightCm = Number(input?.heightCm) || 172;
  const weightKg = Number(input?.weightKg) || 72;
  const targetWeightKg = Number(input?.targetWeightKg) || weightKg;
  const age = Number(input?.age) || 26;
  const gender = input?.gender === 'Female' ? 'Female' : 'Male';
  const goalId = input?.goal || 'recomp';
  const activityId = input?.activityLevel || 'moderate';

  const bmi = calculateBMI(weightKg, heightCm);
  const bmr = calculateBMR({ weightKg, heightCm, age, gender });
  const activityObj =
    ACTIVITY_LEVELS.find((a) => a.id === activityId) || ACTIVITY_LEVELS[2];
  const goalObj =
    FITNESS_GOALS.find((g) => g.id === goalId) || FITNESS_GOALS[2];

  const tdee = Math.round(bmr * activityObj.multiplier);
  const minFloor = gender === 'Female' ? 1200 : 1400;
  const dailyCalories = Math.max(minFloor, tdee + goalObj.delta);

  const proteinGrams = Math.round(weightKg * goalObj.proteinPerKg);
  const fatCalories = Math.round(dailyCalories * 0.25);
  const fatGrams = Math.round(fatCalories / 9);
  const remainingCalories = Math.max(
    120,
    dailyCalories - proteinGrams * 4 - fatGrams * 9
  );
  const carbsGrams = Math.round(remainingCalories / 4);

  return {
    age,
    gender,
    heightCm,
    weightKg,
    targetWeightKg,
    goal: goalObj.id,
    goalLabel: goalObj.label,
    activityLevel: activityObj.id,
    activityLabel: activityObj.label,
    bmi,
    bmiCategory: getBMICategory(bmi),
    bmr,
    tdee,
    dailyCalories,
    proteinGrams,
    carbsGrams,
    fatGrams,
  };
}
