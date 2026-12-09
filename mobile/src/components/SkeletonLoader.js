import React, { useEffect, useRef } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import { FloatingCard, HeroFloatingCard } from './TactileUI';
import { COLORS, GRID_GAP, RADII, SECTION_GAP } from '../theme/tokens';

function usePulseOpacity() {
  const pulse = useRef(new Animated.Value(0.42)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, {
          toValue: 0.9,
          duration: 680,
          useNativeDriver: false,
        }),
        Animated.timing(pulse, {
          toValue: 0.42,
          duration: 680,
          useNativeDriver: false,
        }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [pulse]);

  return pulse;
}

function ShimmerBone({ width = '100%', height = 14, radius = 8, style, dark = false }) {
  const pulse = usePulseOpacity();
  return (
    <Animated.View
      style={[
        {
          width,
          height,
          borderRadius: radius,
          backgroundColor: dark ? 'rgba(255,255,255,0.14)' : COLORS.inset,
          opacity: pulse,
        },
        style,
      ]}
    />
  );
}

export function HomeSkeleton() {
  return (
    <View style={styles.stack}>
      <HeroFloatingCard style={{ gap: 12 }}>
        <ShimmerBone width="40%" height={12} dark />
        <ShimmerBone width="65%" height={24} dark />
        <ShimmerBone width="100%" height={46} radius={23} dark />
      </HeroFloatingCard>

      <View style={styles.twoCol}>
        <FloatingCard style={{ flex: 1, alignItems: 'center', gap: 10 }}>
          <ShimmerBone width={84} height={84} radius={42} />
          <ShimmerBone width="70%" height={12} />
        </FloatingCard>
        <FloatingCard style={{ flex: 1, alignItems: 'center', gap: 10 }}>
          <ShimmerBone width={84} height={84} radius={42} />
          <ShimmerBone width="70%" height={12} />
        </FloatingCard>
      </View>

      <View style={styles.twoCol}>
        <FloatingCard style={{ flex: 1, gap: 10 }}>
          <ShimmerBone width="60%" height={12} />
          <ShimmerBone width="80%" height={20} />
          <ShimmerBone width="100%" height={36} radius={18} />
        </FloatingCard>
        <FloatingCard style={{ flex: 1, gap: 10 }}>
          <ShimmerBone width="60%" height={12} />
          <ShimmerBone width="80%" height={20} />
          <ShimmerBone width="100%" height={36} radius={18} />
        </FloatingCard>
      </View>
    </View>
  );
}

export function WorkoutListSkeleton() {
  return (
    <View style={styles.stack}>
      {[1, 2, 3, 4].map((key) => (
        <FloatingCard key={key} style={styles.rowCard}>
          <ShimmerBone width={38} height={38} radius={19} />
          <View style={{ flex: 1, gap: 8 }}>
            <ShimmerBone width="68%" height={15} />
            <ShimmerBone width="45%" height={11} />
          </View>
        </FloatingCard>
      ))}
    </View>
  );
}

export function NutritionSkeleton() {
  return (
    <View style={styles.stack}>
      {[1, 2, 3, 4].map((key) => (
        <FloatingCard key={key} style={styles.rowCard}>
          <View style={{ flex: 1, gap: 8 }}>
            <ShimmerBone width="60%" height={16} />
            <ShimmerBone width="82%" height={12} />
          </View>
          <ShimmerBone width={44} height={44} radius={22} />
        </FloatingCard>
      ))}
    </View>
  );
}

export function ProgressSkeleton() {
  return (
    <View style={styles.stack}>
      <HeroFloatingCard style={{ gap: 14 }}>
        <ShimmerBone width="45%" height={12} dark />
        <ShimmerBone width="60%" height={30} dark />
        <ShimmerBone width="100%" height={150} radius={16} dark />
      </HeroFloatingCard>
      <FloatingCard style={{ gap: 10 }}>
        <ShimmerBone width="55%" height={14} />
        <ShimmerBone width="85%" height={18} />
        <ShimmerBone width="100%" height={54} radius={14} />
      </FloatingCard>
    </View>
  );
}

export function TypingSkeleton() {
  return (
    <HeroFloatingCard style={styles.typingCard}>
      <ShimmerBone width={9} height={9} radius={5} dark />
      <ShimmerBone width={9} height={9} radius={5} dark />
      <ShimmerBone width={9} height={9} radius={5} dark />
      <ShimmerBone width={76} height={10} radius={5} dark />
    </HeroFloatingCard>
  );
}

const styles = StyleSheet.create({
  stack: {
    gap: SECTION_GAP,
  },
  twoCol: {
    flexDirection: 'row',
    gap: GRID_GAP,
  },
  rowCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  typingCard: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderRadius: RADII.md,
  },
});
