import mongoose, { Types } from 'mongoose';
import {
  conversationListCache,
  friendIdsCache,
  messagesCache,
  presenceCache,
  userProfileCache,
} from './cache.ts';
import { ConversationModel, type IConversationDocument } from './models/Conversation.ts';
import { FriendRequestModel, type IFriendRequestDocument } from './models/FriendRequest.ts';
import { MessageModel, type IMessageDocument } from './models/Message.ts';
import { UserModel } from './models/User.ts';
import { escapeRegex, hashPassword, verifyPassword } from './security.ts';
import type {
  ConversationDTO,
  DiscoverUserDTO,
  FriendRequestDTO,
  FriendshipRelation,
  MessageDTO,
  MessageReactionDTO,
  OnlineStatus,
  PublicUserDTO,
} from './types.ts';

function getInitials(name: string): string {
  return (
    name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? '')
      .join('') || 'U'
  );
}

function formatNowLabel(): string {
  return new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

function makeParticipantKey(idA: string, idB: string): string {
  return [idA, idB].sort().join(':');
}

function toPublicUser(doc: {
  id?: string;
  _id?: Types.ObjectId | string;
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
}): PublicUserDTO {
  const id = doc.id ?? String(doc._id);
  const livePresence = presenceCache.get(id);
  return {
    id,
    name: doc.name,
    handle: doc.handle,
    email: doc.email,
    role: doc.role,
    bio: doc.bio,
    location: doc.location,
    avatarUrl: doc.avatarUrl,
    initials: doc.initials,
    accentColor: doc.accentColor,
    status: livePresence ?? doc.status,
    lastSeen: doc.lastSeen,
  };
}

export async function connectDatabase(): Promise<void> {
  const mongoUri = process.env.MONGODB_URI?.trim();
  if (!mongoUri) {
    throw new Error(
      'MONGODB_URI is required. Server will not start without a MongoDB connection string.'
    );
  }

  await mongoose.connect(mongoUri, {
    serverSelectionTimeoutMS: 5000,
  });

  if (mongoose.connection.readyState !== 1) {
    throw new Error('Failed to establish an active MongoDB connection.');
  }

  console.log('[db] Connected to MongoDB via Mongoose');
}

// ============================================================================
// Repository Functions (MongoDB via Mongoose + JS Map ServerCache)
// ============================================================================

export async function getUserById(userId: string): Promise<PublicUserDTO | null> {
  return userProfileCache
    .getOrSet(userId, async () => {
      if (!Types.ObjectId.isValid(userId)) throw new Error('NOT_FOUND');
      const doc = await UserModel.findById(userId).lean();
      if (!doc) throw new Error('NOT_FOUND');
      return toPublicUser(doc);
    })
    .catch(() => null);
}

export async function registerUser(input: {
  name: string;
  email: string;
  password: string;
  role?: string;
}): Promise<{ user: PublicUserDTO } | { error: string }> {
  const cleanEmail = input.email.trim().toLowerCase();
  const cleanName = input.name.trim();
  const baseHandle =
    '@' +
    (cleanEmail.split('@')[0] || 'user')
      .replace(/[^a-z0-9._-]/g, '')
      .slice(0, 24);
  const passwordHash = await hashPassword(input.password);
  const initials = getInitials(cleanName);

  const existing = await UserModel.findOne({ email: cleanEmail }).lean();
  if (existing) {
    return { error: 'An account with this email already exists.' };
  }

  const handleExists = await UserModel.findOne({ handle: baseHandle }).lean();
  const handle = handleExists
    ? `${baseHandle}${Math.floor(100 + Math.random() * 899)}`
    : baseHandle;

  const doc = await UserModel.create({
    name: cleanName,
    handle,
    email: cleanEmail,
    passwordHash,
    role: input.role?.trim() || 'Team Member',
    bio: 'Hey there! I am using Looma Chat.',
    location: 'Remote',
    initials,
    accentColor: 'bg-blue-600 text-white',
    status: 'online',
    friends: [],
  });

  const dto = toPublicUser(doc);
  userProfileCache.set(dto.id, dto);
  return { user: dto };
}

export async function authenticateUser(
  email: string,
  password: string
): Promise<{ user: PublicUserDTO } | { error: string }> {
  const cleanEmail = email.trim().toLowerCase();
  const doc = await UserModel.findOne({ email: cleanEmail });
  const passwordValid = doc ? await verifyPassword(password, doc.passwordHash) : false;
  if (!doc || !passwordValid) {
    return { error: 'Invalid email or password.' };
  }

  doc.status = 'online';
  await doc.save();

  const dto = toPublicUser(doc);
  userProfileCache.set(dto.id, dto);
  return { user: dto };
}

export async function updateUserProfile(
  userId: string,
  updates: Partial<Pick<PublicUserDTO, 'name' | 'role' | 'bio' | 'location' | 'status'>>
): Promise<PublicUserDTO | null> {
  if (!Types.ObjectId.isValid(userId)) return null;
  const doc = await UserModel.findById(userId);
  if (!doc) return null;

  if (updates.name !== undefined) {
    doc.name = updates.name;
    doc.initials = getInitials(updates.name);
  }
  if (updates.role !== undefined) doc.role = updates.role;
  if (updates.bio !== undefined) doc.bio = updates.bio;
  if (updates.location !== undefined) doc.location = updates.location;
  if (updates.status !== undefined) {
    doc.status = updates.status;
    presenceCache.set(userId, updates.status);
  }

  await doc.save();

  const dto = toPublicUser(doc);
  userProfileCache.set(userId, dto);
  conversationListCache.clear();
  return dto;
}

export async function getFriendIds(userId: string): Promise<string[]> {
  return friendIdsCache.getOrSet(userId, async () => {
    if (!Types.ObjectId.isValid(userId)) return [];
    const doc = await UserModel.findById(userId).select('friends').lean();
    return (doc?.friends ?? []).map((id) => String(id));
  });
}

export async function areFriends(userIdA: string, userIdB: string): Promise<boolean> {
  const friends = await getFriendIds(userIdA);
  return friends.includes(userIdB);
}

export async function getFriendsAndRequests(userId: string): Promise<{
  friends: PublicUserDTO[];
  incomingRequests: FriendRequestDTO[];
  outgoingRequests: FriendRequestDTO[];
}> {
  const friendIds = await getFriendIds(userId);
  const friendDocs = await UserModel.find({ _id: { $in: friendIds } }).lean();
  const friends = friendDocs.map((d) => {
    const dto = toPublicUser(d);
    userProfileCache.set(dto.id, dto);
    return dto;
  });

  const pendingDocs = await FriendRequestModel.find({
    status: 'pending',
    $or: [{ toUserId: userId }, { fromUserId: userId }],
  })
    .sort({ createdAt: -1 })
    .lean();

  const userIdSet = new Set<string>();
  for (const req of pendingDocs) {
    userIdSet.add(String(req.fromUserId));
    userIdSet.add(String(req.toUserId));
  }

  const reqUsers = await UserModel.find({
    _id: { $in: Array.from(userIdSet) },
  }).lean();
  const userMap = new Map<string, PublicUserDTO>(
    reqUsers.map((u) => [String(u._id), toPublicUser(u)])
  );

  const incomingRequests: FriendRequestDTO[] = [];
  const outgoingRequests: FriendRequestDTO[] = [];

  for (const req of pendingDocs) {
    const fromUser = userMap.get(String(req.fromUserId));
    const toUser = userMap.get(String(req.toUserId));
    if (!fromUser || !toUser) continue;
    const dto: FriendRequestDTO = {
      id: String(req._id),
      fromUser,
      toUser,
      status: req.status,
      createdAt: req.createdAt.toISOString(),
    };
    if (String(req.toUserId) === userId) {
      incomingRequests.push(dto);
    } else {
      outgoingRequests.push(dto);
    }
  }

  return { friends, incomingRequests, outgoingRequests };
}

export async function discoverUsers(
  currentUserId: string,
  query: string
): Promise<DiscoverUserDTO[]> {
  if (!Types.ObjectId.isValid(currentUserId)) return [];
  const cleanQuery = query.trim();

  const filter: Record<string, unknown> = {
    _id: { $ne: new Types.ObjectId(currentUserId) },
  };
  if (cleanQuery.length > 0) {
    const rx = new RegExp(escapeRegex(cleanQuery), 'i');
    filter.$or = [{ name: rx }, { handle: rx }, { email: rx }, { role: rx }];
  }

  const candidates = await UserModel.find(filter).limit(30).lean();
  const reqs = await FriendRequestModel.find({
    $or: [{ fromUserId: currentUserId }, { toUserId: currentUserId }],
  }).lean();

  // const outgoingMap = new Map<string, IFriendRequestDocument>();
  // const incomingMap = new Map<string, IFriendRequestDocument>();
  // for (const r of pendingReqs) {
  //   if (String(r.fromUserId) === currentUserId) {
  //     outgoingMap.set(String(r.toUserId), r);
  //   } else {
  //     incomingMap.set(String(r.fromUserId), r);
  //   }
  // }

  const reqsMap = new Map<string, IFriendRequestDocument>();

  for (const r of reqs) {
    if (r.fromUserId.toString() === currentUserId) {
      reqsMap.set(r.toUserId.toString(), r)
    } else {
      reqsMap.set(r.fromUserId.toString(), r)
    }
  }


  return candidates.map((doc) => {
    const dto = toPublicUser(doc);
    userProfileCache.set(dto.id, dto);

    let relation: FriendshipRelation = 'none';
    let requestId: string | undefined;
    const request = reqsMap.get(dto.id)

    if (request.status == "accepted") {
      relation = 'friend';
    } else if (request.status == "pending" && request.fromUserId.toString() == currentUserId ) {
      relation = 'outgoing_pending';
      requestId = String(request._id);
    } else if (request.status == "pending" && request.toUserId.toString() == currentUserId) {
      relation = 'incoming_pending';
      requestId = String(request._id);
    } else {
      relation = "none"
    }

    return { ...dto, relation, requestId };
  });
}


//send frd req to user (using socket)
export async function sendFriendRequest(
  fromUserId: string,
  toUserId: string
): Promise<{ request?: FriendRequestDTO; autoAccepted?: boolean; error?: string }> {
  if (fromUserId === toUserId) {
    return { error: 'You cannot send a friend request to yourself.' };
  }
  if (!Types.ObjectId.isValid(fromUserId) || !Types.ObjectId.isValid(toUserId)) {
    return { error: 'Invalid user ID.' };
  }

  const [fromUser, toUser] = await Promise.all([
    getUserById(fromUserId),
    getUserById(toUserId),
  ]);
  if (!fromUser || !toUser) {
    return { error: 'User not found.' };
  }

  if (await areFriends(fromUserId, toUserId)) {
    return { error: 'You are already connected with this user.' };
  }

  const reverse = await FriendRequestModel.findOne({
    fromUserId: toUserId,
    toUserId: fromUserId,
    status: 'pending',
  });
  if (reverse) {
    const accepted = await acceptFriendRequest(String(reverse._id), fromUserId);
    if (accepted.error) return { error: accepted.error };
    return {
      autoAccepted: true,
      request: {
        id: String(reverse._id),
        fromUser: toUser,
        toUser: fromUser,
        status: 'accepted',
        createdAt: reverse.createdAt.toISOString(),
      },
    };
  }

  const existing = await FriendRequestModel.findOne({
    fromUserId,
    toUserId,
  });
  if (existing) {
    if (existing.status === 'pending') {
      return { error: 'Friend request already sent.' };
    }
    existing.status = 'pending';
    await existing.save();
    return {
      request: {
        id: String(existing._id),
        fromUser,
        toUser,
        status: 'pending',
        createdAt: existing.createdAt.toISOString(),
      },
    };
  }

  const doc = await FriendRequestModel.create({
    fromUserId,
    toUserId,
    status: 'pending',
  });

  return {
    request: {
      id: String(doc._id),
      fromUser,
      toUser,
      status: 'pending',
      createdAt: doc.createdAt.toISOString(),
    },
  };
}


//send accept request to user (using socket)
export async function acceptFriendRequest(
  requestId: string,
  actingUserId: string
): Promise<{
  fromUser?: PublicUserDTO;
  toUser?: PublicUserDTO;
  conversationForSender?: ConversationDTO;
  conversationForReceiver?: ConversationDTO;
  error?: string;
}> {
  if (!Types.ObjectId.isValid(requestId)) {
    return { error: 'Invalid friend request ID.' };
  }
  const reqDoc = await FriendRequestModel.findById(requestId);
  if (!reqDoc || reqDoc.status !== 'pending') {
    return { error: 'Friend request not found or already handled.' };
  }
  if (String(reqDoc.toUserId) !== actingUserId) {
    return { error: 'Not authorized to accept this request.' };
  }

  reqDoc.status = 'accepted';
  await reqDoc.save();

  const fromId = String(reqDoc.fromUserId);
  const toId = String(reqDoc.toUserId);

  await Promise.all([
    UserModel.findByIdAndUpdate(fromId, { $addToSet: { friends: reqDoc.toUserId } }),
    UserModel.findByIdAndUpdate(toId, { $addToSet: { friends: reqDoc.fromUserId } }),
  ]);

  friendIdsCache.delete(fromId);
  friendIdsCache.delete(toId);
  conversationListCache.delete(fromId);
  conversationListCache.delete(toId);

  const participantKey = makeParticipantKey(fromId, toId);
  let convDoc = await ConversationModel.findOne({ participantKey });
  if (!convDoc) {
    convDoc = await ConversationModel.create({
      participantKey,
      participants: [reqDoc.fromUserId, reqDoc.toUserId],
      unreadByUser: new Map(),
      mutedByUser: new Map(),
    });
  }

  const [fromUser, toUser] = await Promise.all([
    getUserById(fromId),
    getUserById(toId),
  ]);
  if (!fromUser || !toUser) return { error: 'User not found.' };

  const convForSender = await buildConversationDTOFromMongo(convDoc, fromId);
  const convForReceiver = await buildConversationDTOFromMongo(convDoc, toId);

  return {
    fromUser,
    toUser,
    conversationForSender: convForSender ?? undefined,
    conversationForReceiver: convForReceiver ?? undefined,
  };
}


//send rejected request to user (using socket)
export async function rejectFriendRequest(
  requestId: string,
  actingUserId: string
): Promise<{ ok: boolean; fromUserId?: string; error?: string }> {
  if (!Types.ObjectId.isValid(requestId)) {
    return { ok: false, error: 'Invalid friend request ID.' };
  }
  const reqDoc = await FriendRequestModel.findById(requestId);
  if (!reqDoc || reqDoc.status !== 'pending') {
    return { ok: false, error: 'Friend request not found.' };
  }
  if (String(reqDoc.toUserId) !== actingUserId) {
    return { ok: false, error: 'Not authorized.' };
  }
  reqDoc.status = 'rejected';
  await reqDoc.save();
  return { ok: true, fromUserId: String(reqDoc.fromUserId) };
}

function toMessageDTO(doc: IMessageDocument): MessageDTO {
  return {
    id: String(doc._id),
    conversationId: String(doc.conversationId),
    senderId: String(doc.senderId),
    text: doc.text,
    imageUrl: doc.imageUrl,
    imageCaption: doc.imageCaption,
    createdAt: doc.createdAt.toISOString(),
    timestampLabel: doc.timestampLabel,
    reactions: (doc.reactions ?? []).map((r) => ({
      emoji: r.emoji,
      userIds: [...r.userIds],
    })),
    status: doc.status,
  };
}

async function buildConversationDTOFromMongo(
  conv: IConversationDocument,
  viewerId: string
): Promise<ConversationDTO | null> {
  const otherId = conv.participants
    .map((p) => String(p))
    .find((id) => id !== viewerId);
  if (!otherId) return null;

  const contact = await getUserById(otherId);
  if (!contact) return null;

  const lastMsgDoc = await MessageModel.findOne({ conversationId: conv._id })
    .sort({ createdAt: -1 })
    .lean();

  return {
    id: String(conv._id),
    contactId: otherId,
    contact,
    unreadCount: conv.unreadByUser?.get(viewerId) ?? 0,
    isMuted: conv.mutedByUser?.get(viewerId) ?? false,
    updatedAt: conv.updatedAt.getTime(),
    lastMessage: lastMsgDoc
      ? {
          id: String(lastMsgDoc._id),
          conversationId: String(lastMsgDoc.conversationId),
          senderId: String(lastMsgDoc.senderId),
          text: lastMsgDoc.text,
          imageUrl: lastMsgDoc.imageUrl,
          imageCaption: lastMsgDoc.imageCaption,
          createdAt: lastMsgDoc.createdAt.toISOString(),
          timestampLabel: lastMsgDoc.timestampLabel,
          reactions: lastMsgDoc.reactions ?? [],
          status: lastMsgDoc.status,
        }
      : undefined,
  };
}

export async function getUserConversations(
  userId: string
): Promise<ConversationDTO[]> {
  return conversationListCache.getOrSet(userId, async () => {
    if (!Types.ObjectId.isValid(userId)) return [];
    const convDocs = await ConversationModel.find({ participants: userId })
      .sort({ updatedAt: -1 })
      .exec();

    const dtos = await Promise.all(
      convDocs.map((c) => buildConversationDTOFromMongo(c, userId))
    );
    return dtos.filter((d): d is ConversationDTO => d !== null);
  });
}

export async function getOrCreateFriendConversation(
  userId: string,
  contactId: string
): Promise<{ conversation?: ConversationDTO; error?: string; status?: number }> {
  if (!Types.ObjectId.isValid(userId) || !Types.ObjectId.isValid(contactId)) {
    return { status: 400, error: 'Invalid user ID.' };
  }

  if (!(await areFriends(userId, contactId))) {
    return {
      status: 403,
      error: 'You must accept a friend request before chatting with this user.',
    };
  }

  const pKey = makeParticipantKey(userId, contactId);
  let doc = await ConversationModel.findOne({ participantKey: pKey });
  if (!doc) {
    doc = await ConversationModel.create({
      participantKey: pKey,
      participants: [new Types.ObjectId(userId), new Types.ObjectId(contactId)],
      unreadByUser: new Map(),
      mutedByUser: new Map(),
    });
    conversationListCache.delete(userId);
    conversationListCache.delete(contactId);
  }

  const dto = await buildConversationDTOFromMongo(doc, userId);
  return dto ? { conversation: dto } : { status: 404, error: 'Contact not found.' };
}

export async function getConversationParticipants(
  conversationId: string
): Promise<string[] | null> {
  if (!Types.ObjectId.isValid(conversationId)) return null;
  const conv = await ConversationModel.findById(conversationId)
    .select('participants')
    .lean();
  if (!conv) return null;
  return conv.participants.map((p) => String(p));
}

export async function getConversationMessages(
  conversationId: string,
  requesterId: string
): Promise<{ messages?: MessageDTO[]; error?: string; status?: number }> {
  const participants = await getConversationParticipants(conversationId);
  if (!participants) {
    return { status: 404, error: 'Conversation not found.' };
  }
  if (!participants.includes(requesterId)) {
    return { status: 403, error: 'Access denied to this conversation.' };
  }

  const messages = await messagesCache.getOrSet(conversationId, async () => {
    const docs = await MessageModel.find({ conversationId })
      .sort({ createdAt: 1 })
      .exec();
    return docs.map(toMessageDTO);
  });

  return { messages };
}


//send message to user (using socket)
export async function createConversationMessage(
  conversationId: string,
  senderId: string,
  payload: { text: string; imageUrl?: string; imageCaption?: string }
): Promise<{
  message?: MessageDTO;
  participants?: string[];
  error?: string;
  status?: number;
}> {
  const participants = await getConversationParticipants(conversationId);
  if (!participants) {
    return { status: 404, error: 'Conversation not found.' };
  }
  if (!participants.includes(senderId)) {
    return { status: 403, error: 'Not a participant in this conversation.' };
  }

  const recipientId = participants.find((id) => id !== senderId);
  if (recipientId && !(await areFriends(senderId, recipientId))) {
    return { status: 403, error: 'Users must be friends to exchange messages.' };
  }

  const timestampLabel = formatNowLabel();
  const doc = await MessageModel.create({
    conversationId: new Types.ObjectId(conversationId),
    senderId: new Types.ObjectId(senderId),
    text: payload.text,
    imageUrl: payload.imageUrl,
    imageCaption: payload.imageCaption,
    timestampLabel,
    reactions: [],
    status: 'delivered',
  });

  const conv = await ConversationModel.findById(conversationId);
  if (conv) {
    if (recipientId) {
      const prevUnread = conv.unreadByUser.get(recipientId) ?? 0;
      conv.unreadByUser.set(recipientId, prevUnread + 1);
    }
    conv.unreadByUser.set(senderId, 0);
    conv.updatedAt = new Date();
    await conv.save();
  }

  const dto = toMessageDTO(doc);
  const cached = messagesCache.get(conversationId);
  if (cached) {
    messagesCache.set(conversationId, [...cached, dto]);
  }
  for (const pid of participants) {
    conversationListCache.delete(pid);
  }

  return { message: dto, participants };
}


//send reaction to user (using socket)
export async function toggleMessageReaction(
  conversationId: string,
  messageId: string,
  emoji: string,
  userId: string
): Promise<{
  reactions?: MessageReactionDTO[];
  participants?: string[];
  error?: string;
  status?: number;
}> {
  const participants = await getConversationParticipants(conversationId);
  if (!participants) return { status: 404, error: 'Conversation not found.' };
  if (!participants.includes(userId)) {
    return { status: 403, error: 'Access denied.' };
  }

  if (!Types.ObjectId.isValid(messageId)) {
    return { status: 404, error: 'Message not found.' };
  }

  const msg = await MessageModel.findOne({
    _id: messageId,
    conversationId,
  });
  if (!msg) return { status: 404, error: 'Message not found.' };

  const current = msg.reactions ?? [];
  const existing = current.find((r) => r.emoji === emoji);
  let nextReactions: MessageReactionDTO[];

  if (!existing) {
    nextReactions = [...current, { emoji, userIds: [userId] }];
  } else {
    const hasReacted = existing.userIds.includes(userId);
    const nextUsers = hasReacted
      ? existing.userIds.filter((id) => id !== userId)
      : [...existing.userIds, userId];

    if (nextUsers.length === 0) {
      nextReactions = current.filter((r) => r.emoji !== emoji);
    } else {
      nextReactions = current.map((r) =>
        r.emoji === emoji ? { ...r, userIds: nextUsers } : r
      );
    }
  }

  msg.reactions = nextReactions;
  await msg.save();

  const cached = messagesCache.get(conversationId);
  if (cached) {
    messagesCache.set(
      conversationId,
      cached.map((m) =>
        m.id === messageId ? { ...m, reactions: nextReactions } : m
      )
    );
  }

  return { reactions: nextReactions, participants };
}


//send seen msg to user (using socket)
export async function markConversationRead(
  conversationId: string,
  userId: string
): Promise<boolean> {
  const participants = await getConversationParticipants(conversationId);
  if (!participants || !participants.includes(userId)) return false;

  const conv = await ConversationModel.findById(conversationId);
  if (!conv) return false;
  conv.unreadByUser.set(userId, 0);
  await conv.save();
  conversationListCache.delete(userId);
  return true;
}

export async function toggleConversationMute(
  conversationId: string,
  userId: string
): Promise<{ isMuted: boolean } | null> {
  const participants = await getConversationParticipants(conversationId);
  if (!participants || !participants.includes(userId)) return null;

  const conv = await ConversationModel.findById(conversationId);
  if (!conv) return null;
  const nextMuted = !(conv.mutedByUser.get(userId) ?? false);
  conv.mutedByUser.set(userId, nextMuted);
  await conv.save();
  conversationListCache.delete(userId);
  return { isMuted: nextMuted };
}
