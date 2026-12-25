import { Schema, model, Types } from "mongoose";

export const ROLES = ["admin", "teacher", "student"] as const;
export type Role = (typeof ROLES)[number];

export interface IUser {
  institute: Types.ObjectId;
  name: string;
  email: string;
  password: string;
  role: Role;
  isActive: boolean;
  tokenVersion: number;
  refreshTokenHash?: string | null;
  failedLoginAttempts: number;
  lockUntil?: Date | null;
}

const userSchema = new Schema<IUser>(
  {
    institute: {
      type: Schema.Types.ObjectId,
      ref: "Institute",
      required: true,
      index: true,
    },
    name: { type: String, required: true, trim: true },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    password: { type: String, required: true, select: false },
    role: { type: String, enum: ROLES, required: true },
    isActive: { type: Boolean, default: true },
    tokenVersion: { type: Number, default: 0 },
    refreshTokenHash: { type: String, select: false, default: null },
    failedLoginAttempts: { type: Number, default: 0, select: false },
    lockUntil: { type: Date, default: null, select: false },
  },
  { timestamps: true },
);
userSchema.index({ institute: 1, createdAt: -1 });
export const UserModel = model<IUser>("User", userSchema);
