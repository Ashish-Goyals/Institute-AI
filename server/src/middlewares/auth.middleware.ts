import type { RequestHandler } from "express";
import { ApiError } from "../utils/ApiError";
import { verifyAccessToken, type AccessPayload } from "../utils/tokens";
import { UserModel, type Role } from "../models/user.model";

declare global {
  namespace Express {
    interface Request {
      user?: { id: string; role: Role; institute: string };
    }
  }
}

export const requireAuth: RequestHandler = async (req, _res, next) => {
  const header = req.headers.authorization;
  const token = header?.startsWith("Bearer ") ? header.slice(7) : undefined;

  if (!token) return next(new ApiError(401, "Not authenticated"));

  let payload: AccessPayload;
  try {
    payload = verifyAccessToken(token);
  } catch {
    return next(new ApiError(401, "Invalid or expired access token"));
  }

  // Stateful check: deactivation, role changes and "logout all" apply instantly
  const user = await UserModel.findById(payload.sub)
    .select("role institute isActive tokenVersion")
    .lean();

  if (!user || !user.isActive || user.tokenVersion !== payload.tv) {
    return next(new ApiError(401, "Session expired, please log in again"));
  }

  req.user = {
    id: user._id.toString(),
    role: user.role, // from the DB, not from the token
    institute: user.institute.toString(),
  };
  next();
};

export const requireRole =
  (...roles: Role[]): RequestHandler =>
  (req, _res, next) => {
    if (!req.user) return next(new ApiError(401, "Not authenticated"));
    if (!roles.includes(req.user.role)) {
      return next(new ApiError(403, "Forbidden: insufficient role"));
    }
    next();
  };
