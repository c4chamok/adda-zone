import mongoose, { Document, Model, Schema, Types } from 'mongoose';

export interface IConversationDocument extends Document {
  _id: Types.ObjectId;
  participantKey: string;
  participants: Types.ObjectId[];
  unreadByUser: Map<string, number>;
  mutedByUser: Map<string, boolean>;
  createdAt: Date;
  updatedAt: Date;
}

const conversationSchema = new Schema<IConversationDocument>(
  {
    participantKey: { type: String, required: true, unique: true },
    participants: [
      { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    ],
    unreadByUser: {
      type: Map,
      of: Number,
      default: () => new Map<string, number>(),
    },
    mutedByUser: {
      type: Map,
      of: Boolean,
      default: () => new Map<string, boolean>(),
    },
  },
  { timestamps: true }
);

export const ConversationModel: Model<IConversationDocument> =
  (mongoose.models.Conversation as Model<IConversationDocument>) ||
  mongoose.model<IConversationDocument>('Conversation', conversationSchema);
