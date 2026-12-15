import type { Types } from "mongoose";
import type { Role } from "../models/user.model";

interface UserLike {
  _id: Types.ObjectId;
  name: string;
  email: string;
  role: Role;
  institute: Types.ObjectId;
}

export const toPublicUser = (u: UserLike) => ({
  id: u._id.toString(),
  name: u.name,
  email: u.email,
  role: u.role,
  institute: u.institute.toString(),
});
