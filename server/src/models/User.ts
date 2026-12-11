import mongoose, { Document, Model, Schema, Types } from 'mongoose';
import type { OnlineStatus } from '../types.ts';

export interface IUserDocument extends Document {
  _id: Types.ObjectId;
  name: string;
  handle: string;
  email: string;
  passwordHash: string;
  role: string;
  bio: string;
  location: string;
  avatarUrl?: string;
  initials: string;
  accentColor: string;
  status: OnlineStatus;
  lastSeen?: string;
  friends: Types.ObjectId[];
  createdAt: Date;
  updatedAt: Date;
}

const userSchema = new Schema<IUserDocument>(
  {
    name: { type: String, required: true, trim: true, maxlength: 80 },
    handle: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    passwordHash: { type: String, required: true },
    role: { type: String, default: 'Team Member', trim: true, maxlength: 80 },
    bio: {
      type: String,
      default: 'Hey there! I am using Adda Zone Chat.',
      maxlength: 280,
    },
    location: { type: String, default: 'Remote', maxlength: 80 },
    avatarUrl: { type: String },
    initials: { type: String, required: true, maxlength: 4 },
    accentColor: { type: String, default: 'bg-blue-600 text-white' },
    status: {
      type: String,
      enum: ['online', 'away', 'offline'],
      default: 'offline',
    },
    lastSeen: { type: String },
    friends: [{ type: Schema.Types.ObjectId, ref: 'User' }],
  },
  { timestamps: true }
);

userSchema.index({ name: 1, handle: 1, email: 1 });

export const UserModel: Model<IUserDocument> =
  (mongoose.models.User as Model<IUserDocument>) ||
  mongoose.model<IUserDocument>('User', userSchema);
