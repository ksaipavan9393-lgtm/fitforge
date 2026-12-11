import React, { useEffect, useRef } from 'react';
import {
  ActivityIndicator,
  Animated,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import {
  COLORS,
  CTA_GLOW,
  FLOATING_BORDER,
  FLOATING_SHADOW,
  HERO_RIM_STYLE,
  HERO_SHADOW,
  INSET_BORDER,
  NEU_SHADOW_SM,
  RADII,
  TABULAR_NUMS,
} from '../theme/tokens';

function useSpringPress(targetScale = 0.98) {
  const scale = useRef(new Animated.Value(1)).current;

  const onPressIn = () => {
    Animated.spring(scale, {
      toValue: targetScale,
      useNativeDriver: false,
      speed: 28,
      bounciness: 5,
    }).start();
  };

  const onPressOut = () => {
    Animated.spring(scale, {
      toValue: 1,
      useNativeDriver: false,
      speed: 20,
      bounciness: 8,
    }).start();
  };

  return { scale, onPressIn, onPressOut };
}

export function FadeSlideSection({ children, delay = 0, style }) {
  const opacity = useRef(new Animated.Value(0)).current;
  const translateY = useRef(new Animated.Value(10)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(opacity, {
        toValue: 1,
        duration: 240,
        delay,
        useNativeDriver: false,
      }),
      Animated.spring(translateY, {
        toValue: 0,
        delay,
        speed: 20,
        bounciness: 4,
        useNativeDriver: false,
      }),
    ]).start();
  }, [delay, opacity, translateY]);

  return (
    <Animated.View style={[{ opacity, transform: [{ translateY }] }, style]}>
      {children}
    </Animated.View>
  );
}

export function HeroFloatingCard({
  children,
  onPress,
  animated = false,
  delay = 0,
  style,
  accessibilityLabel,
}) {
  const { scale, onPressIn, onPressOut } = useSpringPress(0.985);
  const enterOpacity = useRef(new Animated.Value(animated ? 0 : 1)).current;
  const enterY = useRef(new Animated.Value(animated ? 8 : 0)).current;

  useEffect(() => {
    if (!animated) return;
    Animated.parallel([
      Animated.timing(enterOpacity, {
        toValue: 1,
        duration: 220,
        delay,
        useNativeDriver: false,
      }),
      Animated.spring(enterY, {
        toValue: 0,
        delay,
        speed: 20,
        bounciness: 4,
        useNativeDriver: false,
      }),
    ]).start();
  }, [animated, delay, enterOpacity, enterY]);

  const content = (
    <LinearGradient
      colors={COLORS.heroGradient}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={[styles.heroCard, HERO_RIM_STYLE, style]}
    >
      {children}
    </LinearGradient>
  );

  if (onPress) {
    return (
      <Animated.View
        style={[
          HERO_SHADOW,
          {
            borderRadius: RADII.xl,
            backgroundColor: COLORS.navy,
            overflow: 'hidden',
            opacity: enterOpacity,
            transform: [{ translateY: enterY }, { scale }],
          },
        ]}
      >
        <Pressable
          onPress={onPress}
          onPressIn={onPressIn}
          onPressOut={onPressOut}
          accessibilityRole="button"
          accessibilityLabel={accessibilityLabel}
          style={{ borderRadius: RADII.xl, overflow: 'hidden' }}
        >
          {content}
        </Pressable>
      </Animated.View>
    );
  }

  return (
    <Animated.View
      style={[
        HERO_SHADOW,
        {
          borderRadius: RADII.xl,
          backgroundColor: COLORS.navy,
          overflow: 'hidden',
          opacity: enterOpacity,
          transform: [{ translateY: enterY }],
        },
      ]}
    >
      {content}
    </Animated.View>
  );
}

export function FloatingCard({
  children,
  onPress,
  animated = false,
  delay = 0,
  style,
  accessibilityLabel,
}) {
  const { scale, onPressIn, onPressOut } = useSpringPress(0.98);
  const enterOpacity = useRef(new Animated.Value(animated ? 0 : 1)).current;
  const enterY = useRef(new Animated.Value(animated ? 8 : 0)).current;

  useEffect(() => {
    if (!animated) return;
    Animated.parallel([
      Animated.timing(enterOpacity, {
        toValue: 1,
        duration: 220,
        delay,
        useNativeDriver: false,
      }),
      Animated.spring(enterY, {
        toValue: 0,
        delay,
        speed: 20,
        bounciness: 4,
        useNativeDriver: false,
      }),
    ]).start();
  }, [animated, delay, enterOpacity, enterY]);

  const cardStyle = [styles.floatingCard, FLOATING_BORDER, FLOATING_SHADOW, style];

  if (onPress) {
    return (
      <Animated.View
        style={{
          opacity: enterOpacity,
          transform: [{ translateY: enterY }, { scale }],
        }}
      >
        <Pressable
          onPress={onPress}
          onPressIn={onPressIn}
          onPressOut={onPressOut}
          accessibilityRole="button"
          accessibilityLabel={accessibilityLabel}
          style={cardStyle}
        >
          {children}
        </Pressable>
      </Animated.View>
    );
  }

  return (
    <Animated.View
      style={[
        ...cardStyle,
        { opacity: enterOpacity, transform: [{ translateY: enterY }] },
      ]}
    >
      {children}
    </Animated.View>
  );
}

export function InsetRow({ children, onPress, style }) {
  const { scale, onPressIn, onPressOut } = useSpringPress(0.985);
  const rowStyle = [styles.insetRow, INSET_BORDER, style];

  if (onPress) {
    return (
      <Animated.View style={{ transform: [{ scale }] }}>
        <Pressable
          onPress={onPress}
          onPressIn={onPressIn}
          onPressOut={onPressOut}
          accessibilityRole="button"
          style={rowStyle}
        >
          {children}
        </Pressable>
      </Animated.View>
    );
  }

  return <View style={rowStyle}>{children}</View>;
}

export function NeuCard({ variant = 'light', ...props }) {
  if (variant === 'navy') {
    return <HeroFloatingCard {...props} />;
  }
  return <FloatingCard {...props} />;
}

export function GradientPillButton({
  title,
  onPress,
  disabled = false,
  loading = false,
  loadingLabel = '',
  style,
  textStyle,
  accessibilityLabel,
}) {
  const { scale, onPressIn, onPressOut } = useSpringPress(0.975);

  return (
    <Animated.View style={[{ transform: [{ scale }] }, style]}>
      <Pressable
        onPress={onPress}
        onPressIn={onPressIn}
        onPressOut={onPressOut}
        disabled={disabled || loading}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel || title}
        style={[styles.pillWrapper, CTA_GLOW, (disabled || loading) && styles.disabled]}
      >
        <LinearGradient
          colors={COLORS.gradient}
          start={{ x: 0, y: 0.5 }}
          end={{ x: 1, y: 0.5 }}
          style={styles.pillGradient}
        >
          {loading ? (
            <View style={styles.pillLoadingRow}>
              <ActivityIndicator color={COLORS.textOnNavy} />
              {loadingLabel ? (
                <Text style={[styles.pillText, textStyle]} numberOfLines={1}>
                  {loadingLabel}
                </Text>
              ) : null}
            </View>
          ) : (
            <Text style={[styles.pillText, textStyle]} numberOfLines={2}>
              {title}
            </Text>
          )}
        </LinearGradient>
      </Pressable>
    </Animated.View>
  );
}

export function NeuCircleButton({
  label,
  icon,
  onPress,
  variant = 'light',
  size = 48,
  disabled = false,
  delayPressIn = 0,
  accessibilityLabel,
  style,
}) {
  const isNavy = variant === 'navy';
  const isGradient = variant === 'gradient';
  const { scale, onPressIn, onPressOut } = useSpringPress(0.95);
  const effectiveSize = Math.max(48, size);
  const padHit = size < 48 ? Math.ceil((48 - size) / 2) : 0;
  const hitSlop = padHit > 0 ? { top: padHit, bottom: padHit, left: padHit, right: padHit } : undefined;

  if (isGradient) {
    return (
      <Animated.View style={[{ transform: [{ scale }] }, style]}>
        <Pressable
          onPress={onPress}
          onPressIn={onPressIn}
          onPressOut={onPressOut}
          delayPressIn={delayPressIn}
          disabled={disabled}
          hitSlop={hitSlop}
          accessibilityRole="button"
          accessibilityLabel={accessibilityLabel || label}
          style={[
            {
              width: effectiveSize,
              height: effectiveSize,
              borderRadius: effectiveSize / 2,
              overflow: 'hidden',
            },
            CTA_GLOW,
            disabled && styles.disabled,
          ]}
        >
          <LinearGradient
            colors={COLORS.gradient}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={[styles.circleInner, { borderRadius: effectiveSize / 2 }]}
          >
            {icon || (
              <Text style={[styles.circleLabel, { color: COLORS.textOnNavy }]}>
                {label}
              </Text>
            )}
          </LinearGradient>
        </Pressable>
      </Animated.View>
    );
  }

  return (
    <Animated.View style={[{ transform: [{ scale }] }, style]}>
      <Pressable
        onPress={onPress}
        onPressIn={onPressIn}
        onPressOut={onPressOut}
        delayPressIn={delayPressIn}
        disabled={disabled}
        hitSlop={hitSlop}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel || label}
        style={[
          styles.circleBase,
          isNavy ? HERO_RIM_STYLE : FLOATING_BORDER,
          {
            width: effectiveSize,
            height: effectiveSize,
            borderRadius: effectiveSize / 2,
            backgroundColor: isNavy ? COLORS.navySecondary : COLORS.surface,
          },
          isNavy ? HERO_SHADOW : NEU_SHADOW_SM,
          disabled && styles.disabled,
        ]}
      >
        {icon || (
          <Text
            style={[
              styles.circleLabel,
              { color: isNavy ? COLORS.textOnNavy : COLORS.textPrimary },
            ]}
          >
            {label}
          </Text>
        )}
      </Pressable>
    </Animated.View>
  );
}

export function NeuInput({
  value,
  onChangeText,
  placeholder,
  variant = 'light',
  leftElement,
  rightElement,
  multiline = false,
  style,
  inputStyle,
  ...rest
}) {
  const isNavy = variant === 'navy';
  return (
    <View
      style={[
        styles.inputContainer,
        isNavy ? styles.inputNavy : styles.inputLight,
        isNavy ? HERO_RIM_STYLE : INSET_BORDER,
        multiline && styles.inputMultiline,
        style,
      ]}
    >
      {leftElement ? <View style={styles.inputAccessory}>{leftElement}</View> : null}
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={isNavy ? COLORS.textMutedOnNavy : COLORS.textMuted}
        multiline={multiline}
        style={[
          styles.inputField,
          { color: isNavy ? COLORS.textOnNavy : COLORS.textPrimary },
          multiline && styles.inputFieldMultiline,
          inputStyle,
        ]}
        {...rest}
      />
      {rightElement ? <View style={styles.inputAccessory}>{rightElement}</View> : null}
    </View>
  );
}

export function NeuToggle({ value, onValueChange, accessibilityLabel }) {
  const { scale, onPressIn, onPressOut } = useSpringPress(0.95);
  return (
    <Animated.View style={{ transform: [{ scale }] }}>
      <Pressable
        onPress={() => onValueChange(!value)}
        onPressIn={onPressIn}
        onPressOut={onPressOut}
        accessibilityRole="switch"
        accessibilityState={{ checked: !!value }}
        accessibilityLabel={accessibilityLabel}
        style={styles.toggleHitArea}
      >
        <View
          style={[
            styles.toggleTrack,
            value ? styles.toggleTrackOn : styles.toggleTrackOff,
          ]}
        >
          {value ? (
            <LinearGradient
              colors={COLORS.gradient}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={[styles.toggleThumb, styles.toggleThumbOn]}
            />
          ) : (
            <View style={[styles.toggleThumb, styles.toggleThumbOff, NEU_SHADOW_SM]} />
          )}
        </View>
      </Pressable>
    </Animated.View>
  );
}

export function GradientRing({
  progress = 0.65,
  size = 112,
  strokeWidth = 10,
  valueText,
  label,
  sublabel,
  innerColor = COLORS.surface,
  darkText = true,
  ringColors = COLORS.gradient,
}) {
  const clamped = Math.max(0, Math.min(1, Number(progress) || 0));
  const half = size / 2;
  const innerSize = size - strokeWidth * 2;
  const rightDeg = Math.min(clamped, 0.5) * 360 - 180;
  const leftDeg = clamped > 0.5 ? (clamped - 0.5) * 360 - 180 : -180;

  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <View
        style={{
          width: size,
          height: size,
          borderRadius: half,
          backgroundColor: COLORS.inset,
          position: 'absolute',
        }}
      />

      <View
        style={{
          position: 'absolute',
          width: half,
          height: size,
          right: 0,
          overflow: 'hidden',
        }}
      >
        <View
          style={{
            width: size,
            height: size,
            marginLeft: -half,
            borderRadius: half,
            overflow: 'hidden',
            transform: [{ rotate: `${rightDeg}deg` }],
          }}
        >
          <LinearGradient
            colors={ringColors}
            start={{ x: 0.5, y: 0 }}
            end={{ x: 0.5, y: 1 }}
            style={{ width: half, height: size, marginLeft: half }}
          />
        </View>
      </View>

      {clamped > 0.5 ? (
        <View
          style={{
            position: 'absolute',
            width: half,
            height: size,
            left: 0,
            overflow: 'hidden',
          }}
        >
          <View
            style={{
              width: size,
              height: size,
              borderRadius: half,
              overflow: 'hidden',
              transform: [{ rotate: `${leftDeg}deg` }],
            }}
          >
            <LinearGradient
              colors={ringColors}
              start={{ x: 0.5, y: 1 }}
              end={{ x: 0.5, y: 0 }}
              style={{ width: half, height: size }}
            />
          </View>
        </View>
      ) : null}

      <View
        style={[
          styles.ringCenter,
          FLOATING_BORDER,
          {
            width: innerSize,
            height: innerSize,
            borderRadius: innerSize / 2,
            backgroundColor: innerColor,
          },
        ]}
      >
        <Text
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.65}
          maxFontSizeMultiplier={1.35}
          style={[
            styles.ringValue,
            {
              fontSize: size >= 115 ? 20 : 16,
              color: darkText ? COLORS.textPrimary : COLORS.textOnNavy,
            },
          ]}
        >
          {valueText}
        </Text>
        {label ? (
          <Text
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.65}
            maxFontSizeMultiplier={1.3}
            style={[
              styles.ringLabel,
              { color: darkText ? COLORS.textMuted : COLORS.textMutedOnNavy },
            ]}
          >
            {label}
          </Text>
        ) : null}
        {sublabel ? (
          <Text
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.65}
            maxFontSizeMultiplier={1.3}
            style={styles.ringSublabel}
          >
            {sublabel}
          </Text>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  heroCard: {
    borderRadius: RADII.xl,
    padding: 18,
  },
  floatingCard: {
    borderRadius: RADII.lg,
    padding: 16,
    backgroundColor: COLORS.surface,
  },
  insetRow: {
    borderRadius: RADII.sm,
    padding: 12,
    backgroundColor: COLORS.inset,
  },
  pillWrapper: {
    borderRadius: RADII.pill,
    overflow: 'hidden',
    minWidth: 48,
    minHeight: 48,
  },
  pillGradient: {
    minHeight: 48,
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: RADII.pill,
    justifyContent: 'center',
    alignItems: 'center',
  },
  pillLoadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  pillText: {
    color: COLORS.textOnNavy,
    fontSize: 15,
    fontWeight: '700',
    letterSpacing: 0.2,
    textAlign: 'center',
  },
  circleBase: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  circleInner: {
    flex: 1,
    width: '100%',
    justifyContent: 'center',
    alignItems: 'center',
  },
  circleLabel: {
    fontSize: 16,
    fontWeight: '700',
    ...TABULAR_NUMS,
  },
  inputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: RADII.sm,
    minWidth: 48,
    minHeight: 48,
    paddingHorizontal: 14,
  },
  inputLight: {
    backgroundColor: COLORS.inset,
  },
  inputNavy: {
    backgroundColor: COLORS.navySecondary,
  },
  inputMultiline: {
    minHeight: 96,
    alignItems: 'flex-start',
    paddingVertical: 10,
  },
  inputAccessory: {
    marginRight: 8,
  },
  inputField: {
    flex: 1,
    fontSize: 15,
    minHeight: 48,
  },
  inputFieldMultiline: {
    minHeight: 72,
    textAlignVertical: 'top',
  },
  toggleHitArea: {
    minWidth: 56,
    minHeight: 48,
    justifyContent: 'center',
    alignItems: 'center',
  },
  toggleTrack: {
    width: 54,
    height: 30,
    borderRadius: 15,
    padding: 3,
    justifyContent: 'center',
    borderWidth: 1,
  },
  toggleTrackOff: {
    backgroundColor: COLORS.inset,
    borderColor: COLORS.shadow,
  },
  toggleTrackOn: {
    backgroundColor: COLORS.navy,
    borderColor: COLORS.navySecondary,
  },
  toggleThumb: {
    width: 22,
    height: 22,
    borderRadius: 11,
  },
  toggleThumbOff: {
    backgroundColor: COLORS.surface,
    alignSelf: 'flex-start',
  },
  toggleThumbOn: {
    alignSelf: 'flex-end',
  },
  ringCenter: {
    justifyContent: 'center',
    alignItems: 'center',
    padding: 6,
  },
  ringValue: {
    fontWeight: '800',
    ...TABULAR_NUMS,
  },
  ringLabel: {
    fontSize: 10,
    fontWeight: '600',
    marginTop: 1,
  },
  ringSublabel: {
    fontSize: 10,
    fontWeight: '700',
    color: COLORS.coral,
    marginTop: 1,
    ...TABULAR_NUMS,
  },
  disabled: {
    opacity: 0.55,
  },
});
