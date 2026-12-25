import { rateLimit } from "express-rate-limit";

const FIFTEEN_MIN = 15 * 60 * 1000;

const body = (message: string) => ({ success: false, message });

// Every route: stops flooding and scraping
export const globalLimiter = rateLimit({
  windowMs: FIFTEEN_MIN,
  limit: 300,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: body("Too many requests. Please slow down."),
});

// Login / register / change-password: only FAILED attempts count
export const authLimiter = rateLimit({
  windowMs: FIFTEEN_MIN,
  limit: 10,
  skipSuccessfulRequests: true,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: body(
    "Too many failed attempts from this IP. Try again in 15 minutes.",
  ),
});

// Refresh is called often by a real frontend, so a looser limit
export const refreshLimiter = rateLimit({
  windowMs: FIFTEEN_MIN,
  limit: 60,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: body("Too many refresh attempts."),
});

// Endpoints that run bcrypt (about 300 ms of CPU each): protects against CPU exhaustion
export const hashingLimiter = rateLimit({
  windowMs: FIFTEEN_MIN,
  limit: 60,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: body("Too many password operations. Try again later."),
});
