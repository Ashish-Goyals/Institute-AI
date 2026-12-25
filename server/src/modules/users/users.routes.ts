import { Router } from "express";
import { requireAuth, requireRole } from "../../middlewares/auth.middleware";
import { hashingLimiter } from "../../middlewares/rateLimit.middleware";
import { validate } from "../../middlewares/validate.middleware";
import {
  createUserSchema,
  resetPasswordSchema,
  statusSchema,
  updateUserSchema,
} from "./users.schema";
import {
  createUser,
  getUser,
  listUsers,
  resetUserPassword,
  setUserStatus,
  updateUser,
} from "./users.controller";

const router = Router();

// Applies to every route below. Keep this first.
router.use(requireAuth, requireRole("admin"));

router.post("/", hashingLimiter, validate(createUserSchema), createUser);
router.get("/", listUsers);
router.get("/:id", getUser);
router.patch("/:id", validate(updateUserSchema), updateUser);
router.patch("/:id/status", validate(statusSchema), setUserStatus);
router.post(
  "/:id/reset-password",
  hashingLimiter,
  validate(resetPasswordSchema),
  resetUserPassword,
);

export default router;
