import type { Server as HttpServer } from 'node:http';
import { Server as SocketIOServer } from 'socket.io';
import { activeSocketsCache, presenceCache, userProfileCache } from './cache.ts';
import {
  createConversationMessage,
  getConversationParticipants,
  getUserById,
  markConversationRead,
  toggleMessageReaction,
  updateUserProfile,
} from './repository.ts';
import { asSafeString, isAllowedImageUrl, verifyAuthToken } from './security.ts';
import type {
  ClientToServerEvents,
  ServerToClientEvents,
  SocketData,
} from './types.ts';

export type TypedSocketServer = SocketIOServer<
  ClientToServerEvents,
  ServerToClientEvents,
  Record<string, never>,
  SocketData
>;

let ioInstance: TypedSocketServer | null = null;

export function getIO(): TypedSocketServer | null {
  return ioInstance;
}

export function isOriginAllowed(origin: string | undefined): boolean {
  if (!origin) return true; // Native mobile apps (Expo iOS/Android) omit Origin
  const appUrl = process.env.APP_URL?.trim();
  if (appUrl && origin === appUrl) return true;
  try {
    const parsed = new URL(origin);
    if (
      parsed.hostname === 'localhost' ||
      parsed.hostname === '127.0.0.1' ||
      parsed.hostname.endsWith('.run.app')
    ) {
      return true;
    }
    // Allow local LAN IP origins for Expo Go / Metro dev clients
    if (
      /^192\.168\.\d+\.\d+$/.test(parsed.hostname) ||
      /^10\.\d+\.\d+\.\d+$/.test(parsed.hostname)
    ) {
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

export function initSocketServer(httpServer: HttpServer): TypedSocketServer {
  const io: TypedSocketServer = new SocketIOServer(httpServer, {
    cors: {
      origin: (origin, callback) => {
        if (isOriginAllowed(origin)) {
          callback(null, true);
        } else {
          callback(new Error('Origin not allowed'));
        }
      },
      credentials: true,
    },
  });

  io.use(async (socket, next) => {
    const rawToken = socket.handshake.auth?.token;
    if (typeof rawToken !== 'string' || !rawToken) {
      return next(new Error('Authentication token required'));
    }
    const payload = verifyAuthToken(rawToken);
    if (!payload) {
      return next(new Error('Invalid authentication token'));
    }
    const user = await getUserById(payload.sub);
    if (!user) {
      return next(new Error('User not found'));
    }
    socket.data.userId = user.id;
    return next();
  });

  io.on('connection', async (socket) => {
    const userId = socket.data.userId;
    socket.join(`user:${userId}`);

    const existingSockets = activeSocketsCache.get(userId) ?? new Set<string>();
    const wasOffline = existingSockets.size === 0;
    existingSockets.add(socket.id);
    activeSocketsCache.set(userId, existingSockets);
    presenceCache.set(userId, 'online');

    if (wasOffline) {
      await updateUserProfile(userId, { status: 'online' });
      io.emit('presence:update', { userId, status: 'online' });
    }

    socket.on('message:send', async (payload, ack) => {
      if (!payload || typeof payload !== 'object') {
        ack?.({ ok: false, error: 'Invalid payload' });
        return;
      }

      const conversationId = asSafeString(payload.conversationId, 128);
      const text = asSafeString(payload.text, 4000) ?? '';
      const imageUrlRaw = asSafeString(payload.imageUrl, 2_000_000);
      const imageCaption = asSafeString(payload.imageCaption, 200) ?? undefined;

      if (!conversationId) {
        ack?.({ ok: false, error: 'conversationId is required' });
        return;
      }

      const imageUrl =
        imageUrlRaw && isAllowedImageUrl(imageUrlRaw) ? imageUrlRaw : undefined;

      if (!text && !imageUrl) {
        ack?.({ ok: false, error: 'Message text or image is required' });
        return;
      }

      const result = await createConversationMessage(conversationId, userId, {
        text,
        imageUrl,
        imageCaption,
      });

      if (result.error || !result.message || !result.participants) {
        ack?.({ ok: false, error: result.error ?? 'Failed to send message' });
        return;
      }

      for (const participantId of result.participants) {
        io.to(`user:${participantId}`).emit('message:new', result.message);
      }
      ack?.({ ok: true, message: result.message });
    });

    socket.on('message:react', async (payload, ack) => {
      if (!payload || typeof payload !== 'object') {
        ack?.({ ok: false, error: 'Invalid payload' });
        return;
      }

      const conversationId = asSafeString(payload.conversationId, 128);
      const messageId = asSafeString(payload.messageId, 128);
      const emoji = asSafeString(payload.emoji, 16);

      if (!conversationId || !messageId || !emoji) {
        ack?.({ ok: false, error: 'Missing reaction fields' });
        return;
      }

      const result = await toggleMessageReaction(
        conversationId,
        messageId,
        emoji,
        userId
      );

      if (result.error || !result.reactions || !result.participants) {
        ack?.({ ok: false, error: result.error ?? 'Failed to react' });
        return;
      }

      for (const participantId of result.participants) {
        io.to(`user:${participantId}`).emit('message:reaction', {
          conversationId,
          messageId,
          reactions: result.reactions,
        });
      }
      ack?.({ ok: true, reactions: result.reactions });
    });

    socket.on('disconnect', async () => {
      const sockets = activeSocketsCache.get(userId);
      if (sockets) {
        sockets.delete(socket.id);
        if (sockets.size === 0) {
          activeSocketsCache.delete(userId);
          presenceCache.set(userId, 'offline');
          userProfileCache.delete(userId);
          await updateUserProfile(userId, { status: 'offline' });
          io.emit('presence:update', {
            userId,
            status: 'offline',
            lastSeen: 'Just now',
          });
        } else {
          activeSocketsCache.set(userId, sockets);
        }
      }
    });
  });

  ioInstance = io;
  return io;
}
