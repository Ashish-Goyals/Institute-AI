import jwt from "jsonwebtoken";
import crypto from "crypto";
import { env } from "../config/env";
import type { Role } from "../models/user.model";

export interface AccessPayload {
  sub: string; // user id
  role: Role;
  institute: string;
  tv: number; // tokenVersion
}

export interface RefreshPayload {
  sub: string;
  tv: number;
}

const ALGORITHM = "HS256" as const;

export const signAccessToken = (payload: AccessPayload) =>
  jwt.sign(payload, env.JWT_ACCESS_SECRET, {
    algorithm: ALGORITHM,
    expiresIn: env.ACCESS_TOKEN_TTL_SEC, // number = seconds
  });

export const signRefreshToken = (userId: string, tokenVersion: number) =>
  jwt.sign({ sub: userId, tv: tokenVersion }, env.JWT_REFRESH_SECRET, {
    algorithm: ALGORITHM,
    expiresIn: env.REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60,
    jwtid: crypto.randomUUID(), // every refresh token is unique
  });

export const verifyAccessToken = (token: string) =>
  jwt.verify(token, env.JWT_ACCESS_SECRET, {
    algorithms: [ALGORITHM],
  }) as AccessPayload & jwt.JwtPayload;

export const verifyRefreshToken = (token: string) =>
  jwt.verify(token, env.JWT_REFRESH_SECRET, {
    algorithms: [ALGORITHM],
  }) as RefreshPayload & jwt.JwtPayload;

export const hashToken = (token: string) =>
  crypto.createHash("sha256").update(token).digest("hex");
