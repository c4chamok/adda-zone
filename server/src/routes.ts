import express, { NextFunction, Request, Response } from "express";
import { getAllCacheStats } from "./cache.ts";
import {
  acceptFriendRequest,
  authenticateUser,
  createConversationMessage,
  discoverUsers,
  getConversationMessages,
  getFriendsAndRequests,
  getOrCreateFriendConversation,
  getUserById,
  getUserConversations,
  markConversationRead,
  registerUser,
  rejectFriendRequest,
  sendFriendRequest,
  toggleConversationMute,
  toggleMessageReaction,
  updateUserProfile,
} from "./repository.ts";
import {
  asSafeString,
  isAllowedImageUrl,
  signAuthToken,
  verifyAuthToken,
} from "./security.ts";
import { getIO } from "./socket.ts";
import type { OnlineStatus } from "./types.ts";

interface AuthenticatedRequest extends Request {
  userId?: string;
}

function requireAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
): void {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    res.status(401).json({ error: "Authentication required." });
    return;
  }
  const token = authHeader.slice("Bearer ".length).trim();
  const payload = verifyAuthToken(token);
  if (!payload) {
    res.status(401).json({ error: "Invalid or expired session token." });
    return;
  }
  req.userId = payload.sub;
  next();
}

export function createApiRouter() {
  const router = express.Router();

  router.get("/health", (_req, res) => {
    res.json({
      ok: true,
      db: "mongodb",
      cache: getAllCacheStats(),
    });
  });

  // --------------------------------------------------------------------------
  // Authentication
  // --------------------------------------------------------------------------

  router.post("/auth/register", async (req, res) => {
    const name = asSafeString(req.body?.name, 80);
    const email = asSafeString(req.body?.email, 160);
    const password = asSafeString(req.body?.password, 128);
    const role = asSafeString(req.body?.role, 80) ?? undefined;

    if (!name || name.length < 2) {
      res
        .status(400)
        .json({ error: "Full name must be at least 2 characters." });
      return;
    }
    if (!email || !email.includes("@")) {
      res.status(400).json({ error: "Please provide a valid email address." });
      return;
    }
    if (!password || password.length < 4) {
      res
        .status(400)
        .json({ error: "Password must be at least 4 characters." });
      return;
    }

    const result = await registerUser({ name, email, password, role });
    if ("error" in result) {
      res.status(409).json({ error: result.error });
      return;
    }

    const token = signAuthToken(result.user.id, result.user.email);
    res.status(201).json({ token, user: result.user });
  });

  router.post("/auth/login", async (req, res) => {
    const email = asSafeString(req.body?.email, 160);
    const password = asSafeString(req.body?.password, 128);

    if (!email || !password) {
      res.status(400).json({ error: "Email and password are required." });
      return;
    }

    const result = await authenticateUser(email, password);
    if ("error" in result) {
      res.status(401).json({ error: result.error });
      return;
    }

    const token = signAuthToken(result.user.id, result.user.email);
    res.json({ token, user: result.user });
  });

  router.get(
    "/auth/me",
    requireAuth,
    async (req: AuthenticatedRequest, res) => {
      const user = await getUserById(req.userId!);
      if (!user) {
        res.status(404).json({ error: "User not found." });
        return;
      }
      res.json({ user });
    },
  );

  router.patch(
    "/profile",
    requireAuth,
    async (req: AuthenticatedRequest, res) => {
      const name = asSafeString(req.body?.name, 80) ?? undefined;
      const role = asSafeString(req.body?.role, 80) ?? undefined;
      const bio = asSafeString(req.body?.bio, 280) ?? undefined;
      const location = asSafeString(req.body?.location, 80) ?? undefined;
      const rawStatus = asSafeString(req.body?.status, 16);

      let status: OnlineStatus | undefined;
      if (
        rawStatus === "online" ||
        rawStatus === "away" ||
        rawStatus === "offline"
      ) {
        status = rawStatus;
      }

      const updated = await updateUserProfile(req.userId!, {
        name,
        role,
        bio,
        location,
        status,
      });
      if (!updated) {
        res.status(404).json({ error: "User not found." });
        return;
      }

      if (status) {
        getIO()?.emit("presence:update", {
          userId: updated.id,
          status: updated.status,
        });
      }

      res.json({ user: updated });
    },
  );

  // --------------------------------------------------------------------------
  // User Discovery & Friend Requests
  // --------------------------------------------------------------------------

  router.get(
    "/users/search",
    requireAuth,
    async (req: AuthenticatedRequest, res) => {
      const rawQuery = typeof req.query.q === "string" ? req.query.q : "";
      const users = await discoverUsers(req.userId!, rawQuery.slice(0, 80));
      res.json({ users });
    },
  );

  router.get(
    "/friends",
    requireAuth,
    async (req: AuthenticatedRequest, res) => {
      const data = await getFriendsAndRequests(req.userId!);
      res.json(data);
    },
  );

  router.post(
    "/friends/request",
    requireAuth,
    async (req: AuthenticatedRequest, res) => {
      const recipientId = asSafeString(req.body?.recipientId, 128);
      if (!recipientId) {
        res.status(400).json({ error: "recipientId is required." });
        return;
      }

      const result = await sendFriendRequest(req.userId!, recipientId);
      if (result.error || !result.request) {
        res
          .status(400)
          .json({ error: result.error ?? "Unable to send request." });
        return;
      }

      const io = getIO();
      if (result.autoAccepted) {
        io?.to(`user:${req.userId}`).emit("friend:request:accepted", {
          requestId: result.request.id,
          friend: result.request.fromUser,
        });
        io?.to(`user:${recipientId}`).emit("friend:request:accepted", {
          requestId: result.request.id,
          friend: result.request.toUser,
        });
      } else {
        io?.to(`user:${recipientId}`).emit(
          "friend:request:received",
          result.request,
        );
      }

      res.status(201).json({
        request: result.request,
        autoAccepted: Boolean(result.autoAccepted),
      });
    },
  );

  router.post(
    "/friends/requests/:id/accept",
    requireAuth,
    async (req: AuthenticatedRequest, res) => {
      const requestId = asSafeString(req.params.id, 128);
      if (!requestId) {
        res.status(400).json({ error: "Invalid request ID." });
        return;
      }

      const result = await acceptFriendRequest(requestId, req.userId!);
      if (result.error || !result.fromUser || !result.toUser) {
        res
          .status(400)
          .json({ error: result.error ?? "Could not accept request." });
        return;
      }

      const io = getIO();
      io?.to(`user:${result.fromUser.id}`).emit("friend:request:accepted", {
        requestId,
        friend: result.toUser,
        conversation: result.conversationForSender,
      });
      io?.to(`user:${result.toUser.id}`).emit("friend:request:accepted", {
        requestId,
        friend: result.fromUser,
        conversation: result.conversationForReceiver,
      });

      res.json({
        friend: result.fromUser,
        conversation: result.conversationForReceiver,
      });
    },
  );

  router.post(
    "/friends/requests/:id/reject",
    requireAuth,
    async (req: AuthenticatedRequest, res) => {
      const requestId = asSafeString(req.params.id, 128);
      if (!requestId) {
        res.status(400).json({ error: "Invalid request ID." });
        return;
      }

      const result = await rejectFriendRequest(requestId, req.userId!);
      if (!result.ok) {
        res
          .status(400)
          .json({ error: result.error ?? "Could not reject request." });
        return;
      }

      if (result.fromUserId) {
        getIO()
          ?.to(`user:${result.fromUserId}`)
          .emit("friend:request:rejected", { requestId });
      }

      res.json({ ok: true });
    },
  );

  // --------------------------------------------------------------------------
  // Conversations & Messages
  // --------------------------------------------------------------------------

  router.get(
    "/conversations",
    requireAuth,
    async (req: AuthenticatedRequest, res) => {
      const conversations = await getUserConversations(req.userId!);
      res.json({ conversations });
    },
  );

  router.post(
    "/conversations",
    requireAuth,
    async (req: AuthenticatedRequest, res) => {
      const contactId = asSafeString(req.body?.contactId, 128);
      if (!contactId) {
        res.status(400).json({ error: "contactId is required." });
        return;
      }

      const result = await getOrCreateFriendConversation(
        req.userId!,
        contactId,
      );
      if (result.error || !result.conversation) {
        res
          .status(result.status ?? 400)
          .json({ error: result.error ?? "Unable to open conversation." });
        return;
      }

      res.json({ conversation: result.conversation });
    },
  );

  router.patch(
    "/conversations/:id/read",
    requireAuth,
    async (req: AuthenticatedRequest, res) => {
      const convId = asSafeString(req.params.id, 128);
      if (!convId) {
        res.status(400).json({ error: "Invalid conversation ID." });
        return;
      }
      const ok = await markConversationRead(convId, req.userId!);
      if (!ok) {
        res.status(404).json({ error: "Conversation not found." });
        return;
      }
      res.json({ ok: true });
    },
  );

  router.patch(
    "/conversations/:id/mute",
    requireAuth,
    async (req: AuthenticatedRequest, res) => {
      const convId = asSafeString(req.params.id, 128);
      if (!convId) {
        res.status(400).json({ error: "Invalid conversation ID." });
        return;
      }
      const result = await toggleConversationMute(convId, req.userId!);
      if (!result) {
        res.status(404).json({ error: "Conversation not found." });
        return;
      }
      res.json(result);
    },
  );

  router.get(
    "/conversations/:id/messages",
    requireAuth,
    async (req: AuthenticatedRequest, res) => {
      const convId = asSafeString(req.params.id, 128);
      if (!convId) {
        res.status(400).json({ error: "Invalid conversation ID." });
        return;
      }
      const result = await getConversationMessages(convId, req.userId!);
      if (result.error || !result.messages) {
        res
          .status(result.status ?? 400)
          .json({ error: result.error ?? "Could not load messages." });
        return;
      }
      res.json({ messages: result.messages });
    },
  );

  router.post(
    "/conversations/:id/messages",
    requireAuth,
    async (req: AuthenticatedRequest, res) => {
      const convId = asSafeString(req.params.id, 128);
      const text = asSafeString(req.body?.text, 4000) ?? "";
      const rawImageUrl = asSafeString(req.body?.imageUrl, 2_000_000);
      const imageCaption =
        asSafeString(req.body?.imageCaption, 200) ?? undefined;

      if (!convId) {
        res.status(400).json({ error: "Invalid conversation ID." });
        return;
      }

      const imageUrl =
        rawImageUrl && isAllowedImageUrl(rawImageUrl) ? rawImageUrl : undefined;

      if (!text && !imageUrl) {
        res.status(400).json({ error: "Message text or image is required." });
        return;
      }

      const result = await createConversationMessage(convId, req.userId!, {
        text,
        imageUrl,
        imageCaption,
      });

      if (result.error || !result.message || !result.participants) {
        res
          .status(result.status ?? 400)
          .json({ error: result.error ?? "Failed to send message." });
        return;
      }

      const io = getIO();
      for (const participantId of result.participants) {
        io?.to(`user:${participantId}`).emit("message:new", result.message);
      }

      res.status(201).json({ message: result.message });
    },
  );

  router.post(
    "/conversations/:id/messages/:messageId/reactions",
    requireAuth,
    async (req: AuthenticatedRequest, res) => {
      const convId = asSafeString(req.params.id, 128);
      const messageId = asSafeString(req.params.messageId, 128);
      const emoji = asSafeString(req.body?.emoji, 16);

      if (!convId || !messageId || !emoji) {
        res.status(400).json({ error: "Missing reaction fields." });
        return;
      }

      const result = await toggleMessageReaction(
        convId,
        messageId,
        emoji,
        req.userId!,
      );

      if (result.error || !result.reactions || !result.participants) {
        res
          .status(result.status ?? 400)
          .json({ error: result.error ?? "Could not toggle reaction." });
        return;
      }

      const io = getIO();
      for (const participantId of result.participants) {
        io?.to(`user:${participantId}`).emit("message:reaction", {
          conversationId: convId,
          messageId,
          reactions: result.reactions,
        });
      }

      res.json({ reactions: result.reactions });
    },
  );

  return router;
}
