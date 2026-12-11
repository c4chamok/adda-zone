import { create } from 'zustand';
import { expoApi } from '../services/api';

import {
  DiscoverUser,
  UserProfile,
} from '../types/chat';

interface ChatState {
  friends: UserProfile[];
  discoveredUsers: DiscoverUser[];
  searchQuery: string;
  discoverQuery: string;
  activeConversationId: string | null;
  isDiscoverLoading: boolean;

  setSearchQuery: (query: string) => void;
  
  searchDiscoverUsers: (query: string) => Promise<void>;
  
}

export const useChatStore = create<ChatState>((set, get) => ({
  friends: [],
  incomingRequests: [],
  outgoingRequests: [],
  discoveredUsers: [],
  conversations: [],
  messagesByConv: {},
  searchQuery: '',
  discoverQuery: '',
  activeConversationId: null,
  isDiscoverLoading: false,

  setSearchQuery: (query) => set({ searchQuery: query }),

  resetChatState: () => {
    set({
      friends: [],
      discoveredUsers: [],
      searchQuery: '',
      discoverQuery: '',
      activeConversationId: null,
    });
  },

 
  searchDiscoverUsers: async (query) => {
    set({ discoverQuery: query, isDiscoverLoading: true });
    try {
      const { users } = await expoApi.searchUsers(query);
      set({ discoveredUsers: users, isDiscoverLoading: false });
    } catch {
      set({ isDiscoverLoading: false });
    }
  },

  


}));
