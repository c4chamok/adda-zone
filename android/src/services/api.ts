import { Platform } from 'react-native';
import type {

  DiscoverUser,

  OnlineStatus,
  UserProfile,
} from '../types/chat';

export function getApiBaseUrl(): string {
  const configured = process.env.EXPO_PUBLIC_API_URL?.trim();
  if (configured) return configured.replace(/\/+$/, '');
  if (Platform.OS === 'android') return 'http://10.0.2.2:3000';
  return 'http://localhost:3000';
}

let authToken: string | null = null;

export function setExpoApiToken(token: string | null): void {
  authToken = token;
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string> | undefined),
  };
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
  
  getCurrentUser: () => request<{ user: UserProfile }>('/auth/me', { 
    method: 'GET', 
    headers: { Authorization: `Bearer ${authToken}` } 
  }),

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
