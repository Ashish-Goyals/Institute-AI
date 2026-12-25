import type { Request, RequestHandler } from "express";
import bcrypt from "bcryptjs";
import { Types, isObjectIdOrHexString } from "mongoose";
import { ROLES, UserModel, type Role } from "../../models/user.model";
import { ApiError } from "../../utils/ApiError";
import { toPublicUser } from "../../utils/publicUser";
import type { CreateUserInput, UpdateUserInput } from "./users.schema";

const BCRYPT_ROUNDS = 12;

const parseId = (id: string) => {
  if (!isObjectIdOrHexString(id)) throw new ApiError(400, "Invalid user id");
  return id;
};

const toManagedUser = (
  u: Parameters<typeof toPublicUser>[0] & { isActive: boolean },
) => ({
  ...toPublicUser(u),
  isActive: u.isActive,
});

// Finds a user IN THE ADMIN'S OWN INSTITUTE that the admin is allowed to manage
async function findManagedUser(req: Request) {
  const user = await UserModel.findOne({
    _id: parseId(req.params.id as string),
    institute: req.user!.institute, // tenant isolation
  });

  if (!user) throw new ApiError(404, "User not found"); // same answer for "missing" and "other tenant"
  if (user.role === "admin")
    throw new ApiError(403, "Admins cannot be managed via this endpoint");

  return user;
}

export const createUser: RequestHandler = async (req, res) => {
  const { name, email, password, role } = req.body as CreateUserInput;

  if (await UserModel.exists({ email }))
    throw new ApiError(409, "Email already registered");

  const user = await UserModel.create({
    institute: new Types.ObjectId(req.user!.institute), // from the token, never the body
    name,
    email,
    password: await bcrypt.hash(password, BCRYPT_ROUNDS),
    role,
  });

  res.status(201).json({ success: true, user: toManagedUser(user) });
};

export const listUsers: RequestHandler = async (req, res) => {
  // Number(['1','2']) → NaN → falls back to the default, so ?page=1&page=2 can't crash it
  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 20));

  const filter: { institute: string; role?: Role; isActive?: boolean } = {
    institute: req.user!.institute,
  };

  const { role, status } = req.query;
  if (typeof role === "string" && (ROLES as readonly string[]).includes(role)) {
    filter.role = role as Role;
  }
  if (status === "active") filter.isActive = true;
  if (status === "inactive") filter.isActive = false;

  const [users, total] = await Promise.all([
    UserModel.find(filter)
      .sort({ createdAt: -1, _id: -1 }) // _id makes the order stable across pages
      .skip((page - 1) * limit)
      .limit(limit),
    UserModel.countDocuments(filter),
  ]);

  res.json({
    success: true,
    page,
    limit,
    total,
    totalPages: Math.ceil(total / limit),
    users: users.map(toManagedUser),
  });
};

export const getUser: RequestHandler = async (req, res) => {
  const user = await UserModel.findOne({
    _id: parseId(req.params.id as string),
    institute: req.user!.institute,
  });
  if (!user) throw new ApiError(404, "User not found");

  res.json({ success: true, user: toManagedUser(user) });
};

export const updateUser: RequestHandler = async (req, res) => {
  const user = await findManagedUser(req);
  const { name, role } = req.body as UpdateUserInput;

  if (name !== undefined) user.name = name;
  if (role !== undefined) user.role = role; // applies on the next request: requireAuth reads role from the DB

  await user.save();
  res.json({ success: true, user: toManagedUser(user) });
};

export const setUserStatus: RequestHandler = async (req, res) => {
  const user = await findManagedUser(req);
  const { isActive } = req.body as { isActive: boolean };

  await UserModel.updateOne(
    { _id: user._id },
    isActive ? { isActive: true } : { isActive: false, refreshTokenHash: null },
  );

  res.json({
    success: true,
    message: isActive ? "User activated" : "User deactivated and logged out",
  });
};

export const resetUserPassword: RequestHandler = async (req, res) => {
  const user = await findManagedUser(req);
  const { newPassword } = req.body as { newPassword: string };

  await UserModel.updateOne(
    { _id: user._id },
    {
      password: await bcrypt.hash(newPassword, BCRYPT_ROUNDS),
      refreshTokenHash: null,
      failedLoginAttempts: 0,
      lockUntil: null, // an admin reset also unlocks the account
      $inc: { tokenVersion: 1 }, // all existing sessions die
    },
  );

  res.json({
    success: true,
    message: "Password reset. The user must log in again.",
  });
};
