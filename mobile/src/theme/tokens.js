import { Platform } from 'react-native';

export const SCREEN_PAD = 16;
export const SECTION_GAP = 14;
export const GRID_GAP = 12;

export const COLORS = {
  canvas: '#F4F6FA',
  surface: '#FFFFFF',
  inset: '#F1F4F9',
  recessed: '#F1F4F9',
  highlight: '#FFFFFF',
  shadow: '#CBD5E1',
  shadowSoft: '#E2E8F0',

  navy: '#151828',
  navySecondary: '#1E233A',
  heroGradient: ['#151828', '#1E233A'],
  navyDashed: 'rgba(255,255,255,0.14)',

  gradient: ['#FF3B4E', '#FF8A2B'],
  coral: '#FF3B4E',
  coralText: '#C81E35',
  amber: '#FF8A2B',

  textPrimary: '#0F172A',
  textMuted: '#475569',
  textOnNavy: '#F8FAFC',
  textMutedOnNavy: '#94A3B8',

  hydrationBlue: '#3986C9',
  success: '#16A34A',
  danger: '#E11D48',
  hairline: 'rgba(15, 23, 42, 0.05)',
  heroRim: 'rgba(255, 255, 255, 0.10)',
};

export const TABULAR_NUMS = {
  fontVariant: ['tabular-nums'],
};

export const FLOATING_BORDER = {
  borderWidth: 1,
  borderColor: 'rgba(15, 23, 42, 0.04)',
};

export const HERO_RIM_STYLE = {
  borderWidth: 1,
  borderColor: 'rgba(255, 255, 255, 0.10)',
};

export const INSET_BORDER = {
  borderWidth: 1,
  borderColor: 'rgba(15, 23, 42, 0.05)',
};

// Backwards-compatible aliases kept clean without muddy bevel borders
export const NEU_3D_BEVEL = FLOATING_BORDER;
export const NEU_RECESSED_BEVEL = INSET_BORDER;

export const FLOATING_SHADOW = Platform.select({
  web: {
    boxShadow: '0 8px 20px rgba(15, 23, 42, 0.07)',
  },
  ios: {
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.07,
    shadowRadius: 16,
  },
  android: {
    elevation: 5,
  },
});

export const HERO_SHADOW = Platform.select({
  web: {
    boxShadow: '0 14px 28px rgba(21, 24, 40, 0.24)',
  },
  ios: {
    shadowColor: '#151828',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.24,
    shadowRadius: 22,
  },
  android: {
    elevation: 10,
  },
});

export const CTA_GLOW = Platform.select({
  web: {
    boxShadow: '0 8px 18px rgba(255, 59, 78, 0.30)',
  },
  ios: {
    shadowColor: '#FF3B4E',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.28,
    shadowRadius: 14,
  },
  android: {
    elevation: 6,
  },
});

export const NEU_SHADOW = FLOATING_SHADOW;
export const NEU_SHADOW_SM = Platform.select({
  web: {
    boxShadow: '0 4px 12px rgba(15, 23, 42, 0.06)',
  },
  ios: {
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.06,
    shadowRadius: 10,
  },
  android: {
    elevation: 3,
  },
});
export const NAVY_SHADOW = HERO_SHADOW;

export const RADII = {
  sm: 14,
  md: 18,
  lg: 20,
  xl: 24,
  pill: 999,
};
