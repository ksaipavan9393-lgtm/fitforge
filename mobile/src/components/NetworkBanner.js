import React, { useEffect, useState } from 'react';
import { AppState, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  checkBackendHealth,
  flushOfflineWorkoutQueue,
  getNetworkStatus,
  subscribeNetworkStatus,
} from '../config/api';
import { COLORS, RADII, SCREEN_PAD } from '../theme/tokens';

export default function NetworkBanner() {
  const [status, setStatus] = useState(() => getNetworkStatus());
  const [checking, setChecking] = useState(false);

  useEffect(() => {
    const unsub = subscribeNetworkStatus(setStatus);
    const appSub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        checkBackendHealth().then((online) => {
          if (online) flushOfflineWorkoutQueue().catch(() => {});
        });
      }
    });
    return () => {
      unsub();
      if (appSub && typeof appSub.remove === 'function') appSub.remove();
    };
  }, []);

  if (!status.isOffline && !status.queuedCount) {
    return null;
  }

  const handleRetry = async () => {
    if (checking) return;
    setChecking(true);
    try {
      const online = await checkBackendHealth();
      if (online) {
        await flushOfflineWorkoutQueue();
      }
    } finally {
      setChecking(false);
    }
  };

  return (
    <View style={styles.container} pointerEvents="box-none">
      <View style={styles.banner}>
        <Ionicons
          name={status.isOffline ? 'cloud-offline-outline' : 'cloud-upload-outline'}
          size={15}
          color={COLORS.amber}
        />
        <Text style={styles.text} numberOfLines={1}>
          {status.isOffline
            ? status.queuedCount > 0
              ? `Offline · ${status.queuedCount} workout set(s) queued`
              : 'Offline mode · Using cached data'
            : `Syncing ${status.queuedCount} queued set(s)...`}
        </Text>
        <Pressable
          onPress={handleRetry}
          disabled={checking}
          accessibilityRole="button"
          style={styles.retryBtn}
        >
          <Text style={styles.retryText}>{checking ? '...' : 'Retry'}</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    top: 6,
    left: SCREEN_PAD,
    right: SCREEN_PAD,
    zIndex: 50,
  },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.navy,
    borderRadius: RADII.pill,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.14)',
  },
  text: {
    flex: 1,
    color: COLORS.textOnNavy,
    fontSize: 12,
    fontWeight: '700',
  },
  retryBtn: {
    backgroundColor: 'rgba(255, 138, 43, 0.2)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: RADII.pill,
  },
  retryText: {
    color: COLORS.amber,
    fontSize: 11,
    fontWeight: '800',
  },
});
