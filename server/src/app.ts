import express from "express";
import cors from "cors";
import helmet from "helmet";
import cookieParser from "cookie-parser";
import { env } from "./config/env";
import { errorHandler } from "./middlewares/error.middleware";
import { ApiError } from "./utils/ApiError";

const app = express();

app.use(helmet());
app.use(cors({ origin: env.CLIENT_URL, credentials: true }));
app.use(express.json({ limit: "100kb" }));
app.use(cookieParser());

app.get("/api/health", (_req, res) => {
  res.json({ status: "ok" });
});

// No route matched → 404 (must be after all routes)
app.use((_req, _res, next) => next(new ApiError(404, "Route not found")));

// Must be LAST
app.use(errorHandler);

export default app;
