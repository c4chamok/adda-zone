import mongoose, { Document, Model, Schema, Types } from 'mongoose';
import type { MessageReactionDTO } from '../types.ts';

export interface IMessageDocument extends Document {
  _id: Types.ObjectId;
  conversationId: Types.ObjectId;
  senderId: Types.ObjectId;
  text: string;
  imageUrl?: string;
  imageCaption?: string;
  timestampLabel: string;
  reactions: MessageReactionDTO[];
  status: 'sent' | 'delivered' | 'read';
  createdAt: Date;
  updatedAt: Date;
}

const reactionSchema = new Schema<MessageReactionDTO>(
  {
    emoji: { type: String, required: true },
    userIds: [{ type: String, required: true }],
  },
  { _id: false }
);

const messageSchema = new Schema<IMessageDocument>(
  {
    conversationId: {
      type: Schema.Types.ObjectId,
      ref: 'Conversation',
      required: true,
      index: true,
    },
    senderId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    text: { type: String, default: '', maxlength: 4000 },
    imageUrl: { type: String },
    imageCaption: { type: String, maxlength: 200 },
    timestampLabel: { type: String, required: true },
    reactions: { type: [reactionSchema], default: [] },
    status: {
      type: String,
      enum: ['sent', 'delivered', 'read'],
      default: 'sent',
    },
  },
  { timestamps: true }
);

messageSchema.index({ conversationId: 1, createdAt: 1 });

export const MessageModel: Model<IMessageDocument> =
  (mongoose.models.Message as Model<IMessageDocument>) ||
  mongoose.model<IMessageDocument>('Message', messageSchema);
