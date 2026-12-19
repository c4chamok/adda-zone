import { create } from 'zustand';
import { expoApi, getAuthToken, setExpoAuthToken } from '../services/api';
import { OnlineStatus, UserProfile } from '../types/chat';
import * as SecureStore from 'expo-secure-store';


interface AuthState {
  isAuthenticated: boolean;
  isLoading: boolean;
  token: string | null;
  user: UserProfile | null;
  notificationsEnabled: boolean;
  login: (
    email: string,
    password: string
  ) => Promise<{ ok: boolean; error?: string }>;
  fetchUser: () => Promise<void>;
  register: (payload: {
    name: string;
    email: string;
    password: string;
    role?: string;
  }) => Promise<{ ok: boolean; error?: string }>;
  logout: () => void;
  updateProfile: (
    updates: Partial<Pick<UserProfile, 'name' | 'bio' | 'role' | 'location'>>
  ) => Promise<void>;
  setStatus: (status: OnlineStatus) => Promise<void>;
  toggleNotifications: () => void;
}


export const useAuthStore = create<AuthState>((set) => ({
  isAuthenticated: false,
  isLoading: false,
  token: null,
  user: null,
  notificationsEnabled: true,

  login: async (email, password) => {
    set({ isLoading: true });
    try {
      const { token, user } = await expoApi.login(email, password);
      await setExpoAuthToken(token);
      set({ isAuthenticated: true, isLoading: false, token, user });
      return { ok: true };
    } catch (err) {
      set({ isLoading: false });
      return {
        ok: false,
        error: err instanceof Error ? err.message : 'Sign in failed.',
      };
    }
  },

  fetchUser: async () => {
    set({ isLoading: true });
    try{
      const token = await getAuthToken();
      const { user } = await expoApi.getCurrentUser();
      set({ user, isAuthenticated: true, token, isLoading: false });
    }catch (err) {
      set({ isAuthenticated: false, token: null, user: null, isLoading: false });
    }
  },

  register: async (payload) => {
    set({ isLoading: true });
    try {
      const { token, user } = await expoApi.register(payload);
      await setExpoAuthToken(token);
      set({ isAuthenticated: true, isLoading: false, token, user });
      return { ok: true };
    } catch (err) {
      set({ isLoading: false });
      return {
        ok: false,
        error: err instanceof Error ? err.message : 'Registration failed.',
      };
    }
  },

  logout: () => {
    setExpoAuthToken(null);
    set({ isAuthenticated: false, token: null, user: null });
  },

  updateProfile: async (updates) => {
    const { user } = await expoApi.updateProfile(updates);
    set({ user });
  },

  setStatus: async (status) => {
    const { user } = await expoApi.setStatus(status);
    set({ user });
  },

  toggleNotifications: () =>
    set((state) => ({ notificationsEnabled: !state.notificationsEnabled })),
}));