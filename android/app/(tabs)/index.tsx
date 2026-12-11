import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React, { useMemo } from 'react';
import {
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Avatar } from '../../src/components/Avatar';
import { useChatStore } from '../../src/store/useChatStore';

export default function ChatsHistoryScreen() {
  const { width } = useWindowDimensions();
  const maxWidth = width >= 900 ? 760 : undefined;

  const {
    searchQuery,
    setSearchQuery,
  } = useChatStore();


  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View
        style={[
          styles.inner,
          maxWidth ? { maxWidth, alignSelf: 'center', width: '100%' } : null,
        ]}
      >
        <View style={styles.header}>
          <Text style={styles.title}>Chats</Text>
          <View style={styles.searchBox}>
            <Ionicons name="search" size={18} color="#94A3B8" />
            <TextInput
              value={searchQuery}
              onChangeText={setSearchQuery}
              placeholder="Search contact name or message text..."
              placeholderTextColor="#94A3B8"
              style={styles.searchInput}
            />
            {searchQuery.length > 0 && (
              <Pressable onPress={() => setSearchQuery('')} hitSlop={10}>
                <Ionicons name="close-circle" size={18} color="#94A3B8" />
              </Pressable>
            )}
          </View>
        </View>

      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#FFFFFF' },
  inner: { flex: 1 },
  header: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
    gap: 12,
  },
  title: { fontSize: 24, fontWeight: '700', color: '#0F172A' },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F1F5F9',
    borderRadius: 12,
    paddingHorizontal: 12,
    minHeight: 44,
    gap: 8,
  },
  searchInput: { flex: 1, fontSize: 15, color: '#0F172A' },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
    gap: 12,
  },
  rowBody: { flex: 1, gap: 4 },
  rowTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  name: { fontSize: 16, fontWeight: '600', color: '#0F172A', flex: 1 },
  time: { fontSize: 12, color: '#94A3B8', fontVariant: ['tabular-nums'] },
  timeUnread: { color: '#2563EB', fontWeight: '600' },
  rowBottom: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  preview: { fontSize: 13, color: '#64748B', flex: 1 },
  badge: {
    minWidth: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: '#2563EB',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
  },
  badgeText: { color: '#FFFFFF', fontSize: 11, fontWeight: '700' },
  empty: { paddingVertical: 64, alignItems: 'center', gap: 4, paddingHorizontal: 24 },
  emptyTitle: { fontSize: 16, fontWeight: '600', color: '#334155' },
  emptySub: { fontSize: 13, color: '#64748B', textAlign: 'center' },
});
