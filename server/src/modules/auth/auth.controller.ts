import type { CookieOptions, RequestHandler, Response } from "express";
import bcrypt from "bcryptjs";
import type { Types } from "mongoose";
import { env } from "../../config/env";
import { InstituteModel } from "../../models/institute.model";
import { UserModel, type Role } from "../../models/user.model";
import { ApiError } from "../../utils/ApiError";
import { toPublicUser } from "../../utils/publicUser";
import {
  hashToken,
  signAccessToken,
  signRefreshToken,
  verifyRefreshToken,
  type RefreshPayload,
} from "../../utils/tokens";
import type {
  ChangePasswordInput,
  LoginInput,
  RegisterInstituteInput,
} from "./auth.schema";

export const REFRESH_COOKIE = "refreshToken";
export const BCRYPT_ROUNDS = 12;
const MAX_LOGIN_ATTEMPTS = 5;
const LOCK_TIME_MS = 15 * 60 * 1000;

// Computed once at startup: used to equalize login timing for unknown emails
const DUMMY_HASH = bcrypt.hashSync(
  "timing-attack-dummy-password",
  BCRYPT_ROUNDS,
);

export const cookieOptions: CookieOptions = {
  httpOnly: true,
  secure: env.NODE_ENV === "production",
  sameSite: "strict",
  path: "/api/auth",
};

type TokenUser = {
  _id: Types.ObjectId;
  role: Role;
  institute: Types.ObjectId;
  tokenVersion: number;
};

export async function issueTokens(res: Response, user: TokenUser) {
  const userId = user._id.toString();

  const accessToken = signAccessToken({
    sub: userId,
    role: user.role,
    institute: user.institute.toString(),
    tv: user.tokenVersion,
  });
  const refreshToken = signRefreshToken(userId, user.tokenVersion);

  // Store only the HASH of the refresh token
  await UserModel.updateOne(
    { _id: user._id },
    { refreshTokenHash: hashToken(refreshToken) },
  );

  res.cookie(REFRESH_COOKIE, refreshToken, {
    ...cookieOptions,
    maxAge: env.REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000, // cookies use milliseconds
  });

  return accessToken;
}

export const clearRefreshCookie = (res: Response) =>
  res.clearCookie(REFRESH_COOKIE, cookieOptions);

const invalidCredentials = () => new ApiError(401, "Invalid email or password");

export const registerInstitute: RequestHandler = async (req, res) => {
  const { instituteName, slug, name, email, password } =
    req.body as RegisterInstituteInput;

  // Friendly fast errors. The unique indexes are the real guarantee.
  if (await InstituteModel.exists({ slug }))
    throw new ApiError(409, "Institute slug already taken");
  if (await UserModel.exists({ email }))
    throw new ApiError(409, "Email already registered");

  const institute = await InstituteModel.create({ name: instituteName, slug });

  try {
    const admin = await UserModel.create({
      institute: institute._id,
      name,
      email,
      password: await bcrypt.hash(password, BCRYPT_ROUNDS),
      role: "admin", // hard-coded: never taken from the request
    });

    const accessToken = await issueTokens(res, admin);

    res.status(201).json({
      success: true,
      accessToken,
      user: toPublicUser(admin),
      institute: {
        id: institute._id.toString(),
        name: institute.name,
        slug: institute.slug,
      },
    });
  } catch (err) {
    await InstituteModel.deleteOne({ _id: institute._id }); // no orphan institutes
    throw err;
  }
};

export const login: RequestHandler = async (req, res) => {
  const { email, password } = req.body as LoginInput;

  const user = await UserModel.findOne({ email }).select(
    "+password +lockUntil +failedLoginAttempts",
  );

  // Unknown email: still burn the same bcrypt time, then answer generically
  if (!user) {
    await bcrypt.compare(password, DUMMY_HASH);
    throw invalidCredentials();
  }

  // Locked: do not even compare passwords
  if (user.lockUntil && user.lockUntil.getTime() > Date.now()) {
    const minutes = Math.ceil((user.lockUntil.getTime() - Date.now()) / 60000);
    throw new ApiError(
      429,
      `Too many failed attempts. Try again in ${minutes} minute(s).`,
    );
  }

  const passwordOk = await bcrypt.compare(password, user.password);

  if (!passwordOk) {
    // Atomic increment: safe even with parallel attempts
    const updated = await UserModel.findByIdAndUpdate(
      user._id,
      { $inc: { failedLoginAttempts: 1 } },
      { new: true },
    ).select("+failedLoginAttempts");

    if (updated && updated.failedLoginAttempts >= MAX_LOGIN_ATTEMPTS) {
      await UserModel.updateOne(
        { _id: user._id },
        {
          failedLoginAttempts: 0,
          lockUntil: new Date(Date.now() + LOCK_TIME_MS),
        },
      );
    }
    throw invalidCredentials();
  }

  // Checked only AFTER a correct password, so it reveals nothing to guessers
  if (!user.isActive)
    throw new ApiError(403, "Account disabled. Contact your institute admin.");

  if (user.failedLoginAttempts > 0 || user.lockUntil) {
    await UserModel.updateOne(
      { _id: user._id },
      { failedLoginAttempts: 0, lockUntil: null },
    );
  }

  const accessToken = await issueTokens(res, user);
  res.json({ success: true, accessToken, user: toPublicUser(user) });
};

export const refresh: RequestHandler = async (req, res) => {
  const token: string | undefined = req.cookies?.[REFRESH_COOKIE];
  if (!token) throw new ApiError(401, "No refresh token");

  let payload: RefreshPayload;
  try {
    payload = verifyRefreshToken(token);
  } catch {
    clearRefreshCookie(res);
    throw new ApiError(401, "Invalid refresh token");
  }

  const user = await UserModel.findById(payload.sub).select(
    "+refreshTokenHash",
  );
  const tokenHash = hashToken(token);

  if (
    !user ||
    !user.isActive ||
    user.tokenVersion !== payload.tv ||
    user.refreshTokenHash !== tokenHash
  ) {
    // A valid but OLD (already rotated) token was used → assume theft, end every session
    if (user && user.refreshTokenHash && user.refreshTokenHash !== tokenHash) {
      await UserModel.updateOne(
        { _id: user._id },
        { refreshTokenHash: null, $inc: { tokenVersion: 1 } },
      );
    }
    clearRefreshCookie(res);
    throw new ApiError(401, "Session expired, please log in again");
  }

  const accessToken = await issueTokens(res, user); // rotation: new refresh token each time
  res.json({ success: true, accessToken });
};

export const logout: RequestHandler = async (req, res) => {
  const token: string | undefined = req.cookies?.[REFRESH_COOKIE];

  if (token) {
    try {
      const { sub } = verifyRefreshToken(token);
      // Only acts if THIS is the current refresh token (a stolen old one can't log the user out).
      // Wiping the hash ends the refresh side; bumping tokenVersion kills the access token at once.
      await UserModel.updateOne(
        { _id: sub, refreshTokenHash: hashToken(token) },
        { refreshTokenHash: null, $inc: { tokenVersion: 1 } },
      );
    } catch {
      // token already invalid, nothing to revoke
    }
  }

  clearRefreshCookie(res);
  res.json({ success: true, message: "Logged out" });
};

export const logoutAll: RequestHandler = async (req, res) => {
  // tokenVersion bump kills every access and refresh token instantly
  await UserModel.updateOne(
    { _id: req.user!.id },
    { refreshTokenHash: null, $inc: { tokenVersion: 1 } },
  );
  clearRefreshCookie(res);
  res.json({ success: true, message: "Logged out from all sessions" });
};

export const changePassword: RequestHandler = async (req, res) => {
  const { currentPassword, newPassword } = req.body as ChangePasswordInput;

  const user = await UserModel.findById(req.user!.id).select("+password");
  if (!user) throw new ApiError(404, "User not found");

  if (!(await bcrypt.compare(currentPassword, user.password))) {
    throw new ApiError(400, "Current password is incorrect");
  }

  user.password = await bcrypt.hash(newPassword, BCRYPT_ROUNDS);
  user.tokenVersion += 1; // every other session dies
  await user.save();

  // Keep THIS device logged in with fresh tokens
  const accessToken = await issueTokens(res, user);
  res.json({
    success: true,
    message: "Password changed. Other sessions were logged out.",
    accessToken,
  });
};

export const me: RequestHandler = async (req, res) => {
  const user = await UserModel.findById(req.user!.id);
  if (!user) throw new ApiError(404, "User not found");
  res.json({ success: true, user: toPublicUser(user) });
};
