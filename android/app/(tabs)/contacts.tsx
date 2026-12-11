import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Avatar } from '../../src/components/Avatar';
import { useChatStore } from '@/store/useChatStore';

export default function ContactsScreen() {
  const router = useRouter();
  const { width } = useWindowDimensions();
  const maxWidth = width >= 900 ? 760 : undefined;

  const {
    friends,
    discoveredUsers,
    discoverQuery,
    isDiscoverLoading,
    searchDiscoverUsers,
  } = useChatStore();

  const [query, setQuery] = useState(discoverQuery);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      void searchDiscoverUsers(query);
    }, 200);
    return () => clearTimeout(timer);
  }, [query, searchDiscoverUsers]);

  const normalized = query.trim().toLowerCase();
  const filteredFriends = friends.filter((f) => {
    if (!normalized) return true;
    return (
      f.name.toLowerCase().includes(normalized) ||
      f.handle.toLowerCase().includes(normalized) ||
      f.role.toLowerCase().includes(normalized)
    );
  });

  const nonFriends = discoveredUsers.filter((u) => u.relation !== 'friend');


  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View
        style={[
          styles.inner,
          maxWidth ? { maxWidth, alignSelf: 'center', width: '100%' } : null,
        ]}
      >
        <View style={styles.header}>
          <View style={styles.headerTop}>
            <Text style={styles.title}>Contacts</Text>
            <Text style={styles.count}>{friends.length} friends</Text>
          </View>

          <View style={styles.searchBox}>
            <Ionicons name="search" size={18} color="#94A3B8" />
            <TextInput
              value={query}
              onChangeText={setQuery}
              placeholder="Discover new users or filter friends..."
              placeholderTextColor="#94A3B8"
              style={styles.searchInput}
            />
            {query.length > 0 && (
              <Pressable onPress={() => setQuery('')} hitSlop={10}>
                <Ionicons name="close-circle" size={18} color="#94A3B8" />
              </Pressable>
            )}
          </View>

          {errorMsg && <Text style={styles.errorText}>{errorMsg}</Text>}
        </View>

        <ScrollView contentContainerStyle={styles.scrollContent}>
    

          {/* Friends Section */}
          <View style={styles.section}>
            <Text style={styles.sectionHeader}>
              Friends ({filteredFriends.length})
            </Text>
            {filteredFriends.length === 0 ? (
              <Text style={styles.emptySection}>
                No friends match. Add someone below to start chatting.
              </Text>
            ) : (
              filteredFriends.map((item) => (
                <View key={item.id} style={styles.row}>
                  <Pressable
                    style={styles.profileHit}
                    onPress={() => router.push(`/contact/${item.id}`)}
                  >
                    <Avatar
                      name={item.name}
                      initials={item.initials}
                      avatarUri={item.avatarUri ?? item.avatarUrl}
                      accentHex={item.accentHex}
                      status={item.status}
                      showStatus
                      size={46}
                    />
                    <View style={styles.meta}>
                      <Text style={styles.name}>{item.name}</Text>
                      <Text style={styles.role} numberOfLines={1}>
                        {item.status === 'online'
                          ? 'Online'
                          : item.lastSeen ?? 'Offline'}{' '}
                        · {item.role}
                      </Text>
                    </View>
                  </Pressable>

                  <Pressable
                    style={styles.msgBtn}
                    onPress={() => void console.log('TODO: Start chat with', item.name)}
                  >
                    <Ionicons
                      name="chatbubble-outline"
                      size={18}
                      color="#2563EB"
                    />
                  </Pressable>
                </View>
              ))
            )}
          </View>

          {/* Discover People Section */}
          <View style={styles.section}>
            <Text style={styles.sectionHeader}>
              {isDiscoverLoading
                ? 'Searching...'
                : `Discover People (${nonFriends.length})`}
            </Text>
            {nonFriends.length === 0 ? (
              <Text style={styles.emptySection}>
                No new users found for this search.
              </Text>
            ) : (
              nonFriends.map((person) => (
                <View key={person.id} style={styles.row}>
                  <Pressable
                    style={styles.profileHit}
                    onPress={() => router.push(`/contact/${person.id}`)}
                  >
                    <Avatar
                      name={person.name}
                      initials={person.initials}
                      avatarUri={person.avatarUri ?? person.avatarUrl}
                      accentHex={person.accentHex}
                      status={person.status}
                      showStatus
                      size={46}
                    />
                    <View style={styles.meta}>
                      <Text style={styles.name}>{person.name}</Text>
                      <Text style={styles.role} numberOfLines={1}>
                        {person.handle} · {person.role}
                      </Text>
                    </View>
                  </Pressable>

                  {person.relation === 'outgoing_pending' ? (
                    <View style={styles.pendingPill}>
                      <Text style={styles.pendingText}>Requested</Text>
                    </View>
                  ) : person.relation === 'incoming_pending' &&
                    person.requestId ? (
                    <Pressable
                      style={styles.acceptBtn}
                    >
                      <Text style={styles.acceptBtnText}>Accept</Text>
                    </Pressable>
                  ) : (
                    <Pressable
                      style={styles.addBtn}
              
                    >
                      <Ionicons
                        name="person-add-outline"
                        size={16}
                        color="#2563EB"
                      />
                      <Text style={styles.addBtnText}>Add</Text>
                    </Pressable>
                  )}
                </View>
              ))
            )}
          </View>
        </ScrollView>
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
    gap: 10,
  },
  headerTop: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
  },
  title: { fontSize: 24, fontWeight: '700', color: '#0F172A' },
  count: { fontSize: 13, color: '#64748B' },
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
  errorText: { fontSize: 12, color: '#DC2626', fontWeight: '500' },
  scrollContent: { paddingBottom: 32 },
  section: { paddingTop: 14 },
  sectionHeader: {
    paddingHorizontal: 16,
    paddingBottom: 6,
    fontSize: 12,
    fontWeight: '700',
    color: '#64748B',
  },
  sectionHeaderBlue: {
    paddingHorizontal: 16,
    paddingBottom: 6,
    fontSize: 12,
    fontWeight: '700',
    color: '#2563EB',
  },
  emptySection: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    fontSize: 13,
    color: '#64748B',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
    gap: 12,
  },
  requestRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#EFF6FF',
    backgroundColor: '#F8FAFF',
    gap: 10,
  },
  profileHit: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12 },
  meta: { flex: 1, gap: 2 },
  name: { fontSize: 15, fontWeight: '600', color: '#0F172A' },
  role: { fontSize: 13, color: '#64748B' },
  msgBtn: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: '#EFF6FF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  reqActions: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  acceptBtn: {
    minHeight: 38,
    paddingHorizontal: 14,
    borderRadius: 10,
    backgroundColor: '#2563EB',
    alignItems: 'center',
    justifyContent: 'center',
  },
  acceptBtnText: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' },
  rejectBtn: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  addBtn: {
    minHeight: 38,
    paddingHorizontal: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  addBtnText: { color: '#2563EB', fontSize: 12, fontWeight: '700' },
  pendingPill: {
    minHeight: 36,
    paddingHorizontal: 12,
    borderRadius: 10,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  pendingText: { color: '#64748B', fontSize: 12, fontWeight: '600' },
});
