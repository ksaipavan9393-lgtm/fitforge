import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { useNetworkBannerOffset } from '../components/NetworkBanner';
import WorkoutsScreen from './WorkoutsScreen';
import SplitPlannerScreen from './SplitPlannerScreen';
import ProgressScreen from './ProgressScreen';
import { COLORS, FLOATING_BORDER, FLOATING_SHADOW, RADII, SCREEN_PAD } from '../theme/tokens';

const SUB_TABS = [
  { key: 'log', label: 'Log Workout' },
  { key: 'split', label: 'My Split' },
  { key: 'progress', label: 'Progress' },
];

export default function TrainHubScreen({ navigation, route }) {
  const bannerOffset = useNetworkBannerOffset();
  const [activeSubTab, setActiveSubTab] = useState(route?.params?.subTab || 'log');
  const [queuedWorkout, setQueuedWorkout] = useState(null);

  useEffect(() => {
    if (route?.params?.subTab && SUB_TABS.some((t) => t.key === route.params.subTab)) {
      setActiveSubTab(route.params.subTab);
    }
    if (Array.isArray(route?.params?.dayQueue) && route.params.dayQueue.length > 0) {
      setQueuedWorkout({
        dayQueue: route.params.dayQueue,
        dayTitle: route.params.dayTitle || 'Planned Split Day',
        stamp: Date.now(),
      });
      setActiveSubTab('log');
    }
  }, [route?.params?.subTab, route?.params?.dayQueue, route?.params?.dayTitle]);

  const handleStartDayFromSplit = ({ dayQueue, dayTitle }) => {
    setQueuedWorkout({
      dayQueue,
      dayTitle,
      stamp: Date.now(),
    });
    setActiveSubTab('log');
  };

  const handleNavigateSubTab = (subTabKey) => {
    if (SUB_TABS.some((t) => t.key === subTabKey)) {
      setActiveSubTab(subTabKey);
    }
  };

  const logRoute = {
    ...route,
    params: {
      ...(route?.params || {}),
      ...(queuedWorkout || {}),
    },
  };

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <View style={[styles.switcherWrap, { paddingTop: 8 + bannerOffset }]}>
        <View style={[styles.segmentedBar, FLOATING_BORDER, FLOATING_SHADOW]}>
          {SUB_TABS.map((tab) => {
            const active = activeSubTab === tab.key;
            return (
              <Pressable
                key={tab.key}
                onPress={() => setActiveSubTab(tab.key)}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                accessibilityLabel={tab.label}
                style={styles.segmentBtn}
              >
                {active ? (
                  <LinearGradient
                    colors={COLORS.gradient}
                    start={{ x: 0, y: 0.5 }}
                    end={{ x: 1, y: 0.5 }}
                    style={styles.segmentActive}
                  >
                    <Text
                      style={styles.segmentTextActive}
                      numberOfLines={1}
                      adjustsFontSizeToFit
                      minimumFontScale={0.8}
                    >
                      {tab.label}
                    </Text>
                  </LinearGradient>
                ) : (
                  <View style={styles.segmentInactive}>
                    <Text
                      style={styles.segmentTextInactive}
                      numberOfLines={1}
                      adjustsFontSizeToFit
                      minimumFontScale={0.8}
                    >
                      {tab.label}
                    </Text>
                  </View>
                )}
              </Pressable>
            );
          })}
        </View>
      </View>

      <View style={styles.contentWrap}>
        {activeSubTab === 'log' ? (
          <WorkoutsScreen
            navigation={navigation}
            route={logRoute}
            embedded
            onSwitchTrainTab={handleNavigateSubTab}
          />
        ) : activeSubTab === 'split' ? (
          <SplitPlannerScreen
            navigation={navigation}
            embedded
            onStartDayWorkout={handleStartDayFromSplit}
          />
        ) : (
          <ProgressScreen navigation={navigation} embedded />
        )}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.canvas,
  },
  switcherWrap: {
    paddingHorizontal: SCREEN_PAD,
    paddingTop: 8,
    paddingBottom: 6,
  },
  segmentedBar: {
    flexDirection: 'row',
    backgroundColor: COLORS.surface,
    borderRadius: RADII.pill,
    padding: 4,
    gap: 4,
  },
  segmentBtn: {
    flex: 1,
    minWidth: 48,
    minHeight: 48,
    borderRadius: RADII.pill,
    overflow: 'hidden',
  },
  segmentActive: {
    minHeight: 48,
    paddingVertical: 10,
    paddingHorizontal: 8,
    borderRadius: RADII.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segmentInactive: {
    minHeight: 48,
    paddingVertical: 10,
    paddingHorizontal: 8,
    borderRadius: RADII.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segmentTextActive: {
    color: COLORS.textOnNavy,
    fontSize: 13,
    fontWeight: '700',
  },
  segmentTextInactive: {
    color: COLORS.textMuted,
    fontSize: 13,
    fontWeight: '700',
  },
  contentWrap: {
    flex: 1,
  },
});
