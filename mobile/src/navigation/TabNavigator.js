import React from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';

import HomeScreen from '../screens/HomeScreen';
import TrainHubScreen from '../screens/TrainHubScreen';
import NutritionScreen from '../screens/NutritionScreen';
import AICoachScreen from '../screens/AICoachScreen';
import { COLORS, FLOATING_BORDER, FLOATING_SHADOW, RADII, SCREEN_PAD } from '../theme/tokens';

const Tab = createBottomTabNavigator();

const TAB_ICONS = {
  Today: ['sunny', 'sunny-outline'],
  Train: ['barbell', 'barbell-outline'],
  Eat: ['restaurant', 'restaurant-outline'],
  Coach: ['chatbubble-ellipses', 'chatbubble-ellipses-outline'],
};

function FloatingTabBar({ state, descriptors, navigation }) {
  const insets = useSafeAreaInsets();
  return (
    <View
      pointerEvents="box-none"
      style={[
        styles.dockWrapper,
        { bottom: Math.max(insets.bottom + 8, Platform.OS === 'ios' ? 20 : 14) },
      ]}
    >
      <View style={[styles.dockBar, FLOATING_BORDER, FLOATING_SHADOW]}>
        {state.routes.map((route, index) => {
          const isFocused = state.index === index;
          const { options } = descriptors[route.key];
          const label = options.tabBarLabel ?? options.title ?? route.name;
          const [activeIcon, inactiveIcon] = TAB_ICONS[route.name] || [
            'ellipse',
            'ellipse-outline',
          ];

          const onPress = () => {
            const event = navigation.emit({
              type: 'tabPress',
              target: route.key,
              canPreventDefault: true,
            });
            if (!isFocused && !event.defaultPrevented) {
              navigation.navigate(route.name);
            }
          };

          return (
            <Pressable
              key={route.key}
              onPress={onPress}
              accessibilityRole="button"
              accessibilityState={{ selected: isFocused }}
              accessibilityLabel={label}
              style={styles.tabButton}
            >
              {isFocused ? (
                <LinearGradient
                  colors={COLORS.gradient}
                  start={{ x: 0, y: 0.5 }}
                  end={{ x: 1, y: 0.5 }}
                  style={styles.activeIndicator}
                />
              ) : (
                <View style={styles.inactiveIndicator} />
              )}
              <Ionicons
                name={isFocused ? activeIcon : inactiveIcon}
                size={21}
                color={isFocused ? COLORS.coral : COLORS.textMuted}
              />
              <Text
                style={[
                  styles.tabLabel,
                  { color: isFocused ? COLORS.coral : COLORS.textMuted },
                ]}
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.8}
                maxFontSizeMultiplier={1.4}
              >
                {label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

export default function TabNavigator() {
  return (
    <Tab.Navigator
      tabBar={(props) => <FloatingTabBar {...props} />}
      screenOptions={{
        headerShown: false,
      }}
    >
      <Tab.Screen name="Today" component={HomeScreen} />
      <Tab.Screen name="Train" component={TrainHubScreen} />
      <Tab.Screen name="Eat" component={NutritionScreen} />
      <Tab.Screen name="Coach" component={AICoachScreen} />
    </Tab.Navigator>
  );
}

const styles = StyleSheet.create({
  dockWrapper: {
    position: 'absolute',
    left: SCREEN_PAD,
    right: SCREEN_PAD,
    bottom: Platform.OS === 'ios' ? 20 : 12,
  },
  dockBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderRadius: 28,
    minHeight: 64,
    paddingVertical: 6,
    paddingHorizontal: 10,
  },
  tabButton: {
    flex: 1,
    minWidth: 48,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
  },
  activeIndicator: {
    width: 24,
    height: 3,
    borderRadius: 2,
    marginBottom: 2,
  },
  inactiveIndicator: {
    width: 24,
    height: 3,
    marginBottom: 2,
  },
  tabLabel: {
    fontSize: 11,
    fontWeight: '700',
  },
});
