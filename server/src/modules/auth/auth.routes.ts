import { Router } from "express";
import { validate } from "../../middlewares/validate.middleware";
import { requireAuth } from "../../middlewares/auth.middleware";
import {
  authLimiter,
  refreshLimiter,
} from "../../middlewares/rateLimit.middleware";
import {
  changePasswordSchema,
  loginSchema,
  registerInstituteSchema,
} from "./auth.schema";
import {
  changePassword,
  login,
  logout,
  logoutAll,
  me,
  refresh,
  registerInstitute,
} from "./auth.controller";

const router = Router();

// Public
router.post(
  "/register-institute",
  authLimiter,
  validate(registerInstituteSchema),
  registerInstitute,
);
router.post("/login", authLimiter, validate(loginSchema), login);
router.post("/refresh", refreshLimiter, refresh);
router.post("/logout", logout);

// Authenticated
router.get("/me", requireAuth, me);
router.post("/logout-all", requireAuth, logoutAll);
router.post(
  "/change-password",
  requireAuth,
  authLimiter,
  validate(changePasswordSchema),
  changePassword,
);

export default router;
