import React, { useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Avatar } from '../../src/components/Avatar';
import { useAuthStore } from '../../src/store/useAuthStore';
import { OnlineStatus } from '../../src/types/chat';

const STATUS_LIST: { value: OnlineStatus; label: string }[] = [
  { value: 'online', label: 'Online' },
  { value: 'away', label: 'Away' },
  { value: 'offline', label: 'Offline' },
];

export default function ProfileSettingsScreen() {
  const { width } = useWindowDimensions();
  const maxWidth = width >= 900 ? 720 : undefined;

  const {
    user,
    notificationsEnabled,
    updateProfile,
    setStatus,
    toggleNotifications,
    logout,
  } = useAuthStore();

  const [name, setName] = useState(user.name);
  const [role, setRole] = useState(user.role);
  const [bio, setBio] = useState(user.bio);
  const [saved, setSaved] = useState(false);

  const handleSave = async () => {
    await updateProfile({ name, role, bio });
    setSaved(true);
    setTimeout(() => setSaved(false), 1500);
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView
        contentContainerStyle={[
          styles.container,
          maxWidth ? { maxWidth, alignSelf: 'center', width: '100%' } : null,
        ]}
      >
        <Text style={styles.title}>Profile Settings</Text>

        <View style={styles.userRow}>
          <Avatar
            name={user.name}
            initials={user.initials}
            avatarUri={user.avatarUri ?? user.avatarUrl}
            accentHex={user.accentHex}
            status={user.status}
            showStatus
            size={60}
          />
          <View style={styles.userMeta}>
            <Text style={styles.userName}>{user.name}</Text>
            <Text style={styles.userSub}>
              {user.handle} · {user.email}
            </Text>
          </View>
        </View>

        <Text style={styles.sectionLabel}>Availability</Text>
        <View style={styles.segmented}>
          {STATUS_LIST.map((item) => {
            const active = user.status === item.value;
            return (
              <Pressable
                key={item.value}
                onPress={() => void setStatus(item.value)}
                style={[styles.segmentBtn, active && styles.segmentActive]}
              >
                <Text style={[styles.segmentText, active && styles.segmentTextActive]}>
                  {item.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <View style={styles.form}>
          <Text style={styles.label}>Display Name</Text>
          <TextInput value={name} onChangeText={setName} style={styles.input} />

          <Text style={styles.label}>Role</Text>
          <TextInput value={role} onChangeText={setRole} style={styles.input} />

          <Text style={styles.label}>Bio</Text>
          <TextInput
            value={bio}
            onChangeText={setBio}
            multiline
            numberOfLines={3}
            style={[styles.input, styles.textArea]}
          />

          <Pressable style={styles.saveBtn} onPress={() => void handleSave()}>
            <Text style={styles.saveText}>{saved ? 'Saved' : 'Save Profile'}</Text>
          </Pressable>
        </View>

        <View style={styles.prefRow}>
          <View>
            <Text style={styles.prefTitle}>Push Notifications</Text>
            <Text style={styles.prefSub}>Direct messages and reactions</Text>
          </View>
          <Switch value={notificationsEnabled} onValueChange={toggleNotifications} />
        </View>

        <Pressable style={styles.logoutBtn} onPress={logout}>
          <Text style={styles.logoutText}>Sign Out</Text>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#FFFFFF' },
  container: { padding: 16, paddingBottom: 40 },
  title: { fontSize: 24, fontWeight: '700', color: '#0F172A', marginBottom: 20 },
  userRow: { flexDirection: 'row', alignItems: 'center', gap: 14, marginBottom: 24 },
  userMeta: { flex: 1, gap: 2 },
  userName: { fontSize: 18, fontWeight: '700', color: '#0F172A' },
  userSub: { fontSize: 13, color: '#64748B' },
  sectionLabel: { fontSize: 13, fontWeight: '600', color: '#475569', marginBottom: 8 },
  segmented: {
    flexDirection: 'row',
    backgroundColor: '#F1F5F9',
    borderRadius: 12,
    padding: 4,
    marginBottom: 24,
  },
  segmentBtn: {
    flex: 1,
    minHeight: 40,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segmentActive: { backgroundColor: '#FFFFFF' },
  segmentText: { fontSize: 13, fontWeight: '600', color: '#64748B' },
  segmentTextActive: { color: '#0F172A' },
  form: { gap: 10, marginBottom: 24 },
  label: { fontSize: 13, fontWeight: '600', color: '#475569', marginTop: 4 },
  input: {
    minHeight: 46,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#F8FAFC',
    paddingHorizontal: 14,
    fontSize: 15,
    color: '#0F172A',
  },
  textArea: { minHeight: 84, paddingTop: 12, textAlignVertical: 'top' },
  saveBtn: {
    minHeight: 48,
    borderRadius: 12,
    backgroundColor: '#2563EB',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 8,
  },
  saveText: { color: '#FFFFFF', fontSize: 15, fontWeight: '600' },
  prefRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 14,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: '#E2E8F0',
    marginBottom: 24,
  },
  prefTitle: { fontSize: 15, fontWeight: '600', color: '#0F172A' },
  prefSub: { fontSize: 12, color: '#64748B', marginTop: 2 },
  logoutBtn: {
    minHeight: 48,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#FECACA',
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoutText: { color: '#DC2626', fontSize: 15, fontWeight: '600' },
});
