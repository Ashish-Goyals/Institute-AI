import mongoose from "mongoose";
import { env } from "./env";

// Defense in depth against NoSQL injection: objects with $-keys in filters
// are treated as literal values. Use mongoose.trusted() for your own $ operators.
mongoose.set("sanitizeFilter", true);
mongoose.set("strictQuery", true);

export async function connectDB() {
  await mongoose.connect(env.MONGO_URI);
  console.log(" MongoDB connected");
}
