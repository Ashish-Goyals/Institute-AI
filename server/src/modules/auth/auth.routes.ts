import { Router } from "express";
import { validate } from "../../middlewares/validate.middleware";
import { authLimiter } from "../../middlewares/rateLimit.middleware";
import { loginSchema, registerInstituteSchema } from "./auth.schema";
import { login, registerInstitute } from "./auth.controller";

const router = Router();

router.post(
  "/register-institute",
  authLimiter,
  validate(registerInstituteSchema),
  registerInstitute,
);
router.post("/login", authLimiter, validate(loginSchema), login);

export default router;
