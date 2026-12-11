export type OnlineStatus = 'online' | 'away' | 'offline';

export type FriendRequestStatus = 'pending' | 'accepted' | 'rejected';

export type FriendshipRelation =
  | 'friend'
  | 'outgoing_pending'
  | 'incoming_pending'
  | 'none';

export interface UserProfile {
  id: string;
  name: string;
  handle: string;
  email: string;
  role: string;
  bio: string;
  location: string;
  avatarUri?: string;
  avatarUrl?: string;
  initials: string;
  accentHex?: string;
  accentColor?: string;
  status: OnlineStatus;
  lastSeen?: string;
}

export interface DiscoverUser extends UserProfile {
  relation: FriendshipRelation;
  requestId?: string;
}
