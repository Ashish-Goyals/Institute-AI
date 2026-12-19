import type { RequestHandler } from "express";
import type { ZodType } from "zod";
import { ApiError } from "../utils/ApiError";

export const validate =
  (schema: ZodType): RequestHandler =>
  (req, _res, next) => {
    // Express 5: req.body is undefined when no body was parsed; safeParse handles it
    const result = schema.safeParse(req.body);

    if (!result.success) {
      const details = result.error.issues.map((i) => ({
        field: i.path.join("."),
        message: i.message,
      }));
      return next(new ApiError(400, "Validation failed", details));
    }

    req.body = result.data; // cleaned data only: unknown keys are gone
    next();
  };
