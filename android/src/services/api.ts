import { Platform } from 'react-native';
import type {

  DiscoverUser,

  OnlineStatus,
  UserProfile,
} from '../types/chat';
import * as SecureStore from 'expo-secure-store';

export function getApiBaseUrl(): string {
  const configured = process.env.EXPO_PUBLIC_API_URL?.trim();
  if (configured) return configured.replace(/\/+$/, '');
  if (Platform.OS === 'android') return 'http://192.168.10.131:3000';
  return 'http://localhost:3000';
}

export const getAuthToken = async () => {

  if (Platform.OS === 'web') {
    return window.localStorage.getItem('auth_token');
  }

  return SecureStore.getItemAsync('auth_token');
}
export const setExpoAuthToken = async (token: string | null) => {
  if (Platform.OS === 'web') {
    if (token) {
      window.localStorage.setItem('auth_token', token);
    } else {
      window.localStorage.removeItem('auth_token');
    }
  } else {

    if (token) {
      await SecureStore.setItemAsync('auth_token', token);
    } else {
      await SecureStore.deleteItemAsync('auth_token');
    }
  }
};

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string> | undefined),
  };
  const authToken = await getAuthToken();
  if (authToken) {
    headers.Authorization = `Bearer ${authToken}`;
  }

  const res = await fetch(`${getApiBaseUrl()}/api${path}`, {
    ...options,
    headers,
  });

  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}

export const expoApi = {
  register: (payload: {
    name: string;
    email: string;
    password: string;
    role?: string;
  }) =>
    request<{ token: string; user: UserProfile }>('/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  login: (email: string, password: string) =>
    request<{ token: string; user: UserProfile }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }),

  getCurrentUser: async () => {
    const authToken = await getAuthToken();
    if (!authToken) {
      throw new Error('No auth token found');
    }
    return request<{ user: UserProfile }>('/auth/me', {
      method: 'GET',
      headers: { Authorization: `Bearer ${authToken}` }
    })
  },


  updateProfile: (
    updates: Partial<
      Pick<UserProfile, 'name' | 'role' | 'bio' | 'location' | 'status'>
    >
  ) =>
    request<{ user: UserProfile }>('/profile', {
      method: 'PATCH',
      body: JSON.stringify(updates),
    }),

  setStatus: (status: OnlineStatus) =>
    request<{ user: UserProfile }>('/profile', {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    }),

  searchUsers: (query: string) =>
    request<{ users: DiscoverUser[] }>(
      `/users/search?q=${encodeURIComponent(query)}`
    ),

};
