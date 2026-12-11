import mongoose, { Document, Model, Schema, Types } from 'mongoose';
import type { FriendRequestStatus } from '../types.ts';

export interface IFriendRequestDocument extends Document {
  _id: Types.ObjectId;
  fromUserId: Types.ObjectId;
  toUserId: Types.ObjectId;
  status: FriendRequestStatus;
  createdAt: Date;
  updatedAt: Date;
}

const friendRequestSchema = new Schema<IFriendRequestDocument>(
  {
    fromUserId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    toUserId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    status: {
      type: String,
      enum: ['pending', 'accepted', 'rejected'],
      default: 'pending',
    },
  },
  { timestamps: true }
);

friendRequestSchema.index({ fromUserId: 1, toUserId: 1 }, { unique: true });

export const FriendRequestModel: Model<IFriendRequestDocument> =
  (mongoose.models.FriendRequest as Model<IFriendRequestDocument>) ||
  mongoose.model<IFriendRequestDocument>('FriendRequest', friendRequestSchema);
