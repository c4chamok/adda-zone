export type OnlineStatus = 'online' | 'away' | 'offline';

export type FriendRequestStatus = 'pending' | 'accepted' | 'rejected';

export type FriendshipRelation =
  | 'friend'
  | 'outgoing_pending'
  | 'incoming_pending'
  | 'none';

export interface MessageReactionDTO {
  emoji: string;
  userIds: string[];
}

export interface PublicUserDTO {
  id: string;
  name: string;
  handle: string;
  email: string;
  role: string;
  bio: string;
  location: string;
  avatarUrl?: string;
  initials: string;
  accentColor: string;
  status: OnlineStatus;
  lastSeen?: string;
}

export interface DiscoverUserDTO extends PublicUserDTO {
  relation: FriendshipRelation;
  requestId?: string;
}

export interface FriendRequestDTO {
  id: string;
  fromUser: PublicUserDTO;
  toUser: PublicUserDTO;
  status: FriendRequestStatus;
  createdAt: string;
}

export interface MessageDTO {
  id: string;
  conversationId: string;
  senderId: string;
  text: string;
  imageUrl?: string;
  imageCaption?: string;
  createdAt: string;
  timestampLabel: string;
  reactions: MessageReactionDTO[];
  status: 'sent' | 'delivered' | 'read';
}

export interface ConversationDTO {
  id: string;
  contactId: string;
  contact: PublicUserDTO;
  unreadCount: number;
  isMuted: boolean;
  updatedAt: number;
  lastMessage?: MessageDTO;
}

export interface AuthResponseDTO {
  token: string;
  user: PublicUserDTO;
}

export interface ServerToClientEvents {
  'message:new': (message: MessageDTO) => void;
  'message:reaction': (payload: {
    conversationId: string;
    messageId: string;
    reactions: MessageReactionDTO[];
  }) => void;
  'presence:update': (payload: {
    userId: string;
    status: OnlineStatus;
    lastSeen?: string;
  }) => void;
  'friend:request:received': (request: FriendRequestDTO) => void;
  'friend:request:accepted': (payload: {
    requestId: string;
    friend: PublicUserDTO;
    conversation?: ConversationDTO;
  }) => void;
  'friend:request:rejected': (payload: { requestId: string }) => void;
  'typing:update': (payload: {
    conversationId: string;
    userId: string;
    isTyping: boolean;
  }) => void;
}

export interface ClientToServerEvents {
  'message:send': (
    payload: {
      conversationId: string;
      text: string;
      imageUrl?: string;
      imageCaption?: string;
    },
    ack?: (res: { ok: boolean; message?: MessageDTO; error?: string }) => void
  ) => void;
  'message:react': (
    payload: {
      conversationId: string;
      messageId: string;
      emoji: string;
    },
    ack?: (res: { ok: boolean; reactions?: MessageReactionDTO[]; error?: string }) => void
  ) => void;
  'conversation:read': (payload: { conversationId: string }) => void;
  'typing:start': (payload: { conversationId: string }) => void;
  'typing:stop': (payload: { conversationId: string }) => void;
}

export interface SocketData {
  userId: string;
}
