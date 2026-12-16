import React from 'react';
import { Image, StyleSheet, View } from 'react-native';
import { COLORS, HERO_RIM_STYLE, RADII } from '../theme/tokens';

const ICON_MARK = require('../../assets/icon.png');
const BRAND_BANNER = require('../../assets/brand-banner.png');

export default function FitForgeLogo({
  variant = 'icon',
  size = 44,
  height = 144,
  style,
  accessibilityLabel,
}) {
  if (variant === 'banner') {
    return (
      <View style={[styles.bannerFrame, HERO_RIM_STYLE, { height }, style]}>
        <Image
          source={BRAND_BANNER}
          style={styles.bannerImage}
          resizeMode="contain"
          accessibilityLabel={accessibilityLabel || 'FitForge Train Track Transform'}
        />
      </View>
    );
  }

  const radius = Math.round(size * 0.28);
  return (
    <View
      style={[
        styles.iconFrame,
        HERO_RIM_STYLE,
        { width: size, height: size, borderRadius: radius },
        style,
      ]}
    >
      <Image
        source={ICON_MARK}
        style={[styles.iconImage, { borderRadius: radius }]}
        resizeMode="cover"
        accessibilityLabel={accessibilityLabel || 'FitForge emblem'}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  bannerFrame: {
    width: '100%',
    backgroundColor: '#050505',
    borderRadius: RADII.lg,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 6,
  },
  bannerImage: {
    width: '100%',
    height: '100%',
  },
  iconFrame: {
    backgroundColor: '#050505',
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    borderColor: COLORS.heroRim,
  },
  iconImage: {
    width: '100%',
    height: '100%',
  },
});
