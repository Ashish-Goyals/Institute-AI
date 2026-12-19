import { z } from "zod";
import { emailSchema, nameSchema, passwordSchema } from "../auth/auth.schema";

const manageableRole = z.enum(["teacher", "student"]); // admins can't create admins

export const createUserSchema = z.object({
  name: nameSchema,
  email: emailSchema,
  password: passwordSchema,
  role: manageableRole,
});

export const updateUserSchema = z
  .object({
    name: nameSchema.optional(),
    role: manageableRole.optional(),
  })
  .refine((d) => d.name !== undefined || d.role !== undefined, {
    message: "Provide name or role to update",
  });

export const statusSchema = z.object({
  isActive: z.boolean(),
});

export const resetPasswordSchema = z.object({
  newPassword: passwordSchema,
});

export type CreateUserInput = z.infer<typeof createUserSchema>;
export type UpdateUserInput = z.infer<typeof updateUserSchema>;
    