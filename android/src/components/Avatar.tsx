import React from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import { OnlineStatus } from '../types/chat';

interface AvatarProps {
  name: string;
  initials: string;
  avatarUri?: string;
  accentHex?: string;
  status?: OnlineStatus;
  showStatus?: boolean;
  size?: number;
}

const STATUS_DOT_COLOR: Record<OnlineStatus, string> = {
  online: '#10B981',
  away: '#F59E0B',
  offline: '#94A3B8',
};

export function Avatar({
  initials,
  avatarUri,
  accentHex = '#2563EB',
  status = 'offline',
  showStatus = false,
  size = 44,
}: AvatarProps) {
  const dotSize = Math.max(10, Math.round(size * 0.26));

  return (
    <View style={[styles.wrapper, { width: size, height: size }]}>
      {avatarUri ? (
        <Image
          source={{ uri: avatarUri }}
          style={{ width: size, height: size, borderRadius: size / 2 }}
        />
      ) : (
        <View
          style={[
            styles.fallback,
            {
              width: size,
              height: size,
              borderRadius: size / 2,
              backgroundColor: accentHex,
            },
          ]}
        >
          <Text style={[styles.initials, { fontSize: Math.round(size * 0.36) }]}>
            {initials}
          </Text>
        </View>
      )}

      {showStatus && (
        <View
          style={[
            styles.statusDot,
            {
              width: dotSize,
              height: dotSize,
              borderRadius: dotSize / 2,
              backgroundColor: STATUS_DOT_COLOR[status],
            },
          ]}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    position: 'relative',
  },
  fallback: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  initials: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  statusDot: {
    position: 'absolute',
    right: 0,
    bottom: 0,
    borderWidth: 2,
    borderColor: '#FFFFFF',
  },
});
