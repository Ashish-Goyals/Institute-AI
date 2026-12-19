import { z } from "zod";

export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .email("Invalid email")
  .max(254);

export const nameSchema = z.string().trim().min(2).max(80);

// Applied only when SETTING a password, never on login
export const passwordSchema = z
  .string()
  .min(8, "At least 8 characters")
  .regex(/[a-z]/, "Needs a lowercase letter")
  .regex(/[A-Z]/, "Needs an uppercase letter")
  .regex(/[0-9]/, "Needs a number")
  .regex(/[^A-Za-z0-9]/, "Needs a special character")
  .refine(
    (s) => Buffer.byteLength(s, "utf8") <= 72,
    "Password is too long (max 72 bytes)",
  );

const RESERVED_SLUGS = [
  "admin",
  "api",
  "www",
  "app",
  "support",
  "help",
  "static",
  "mail",
];

export const registerInstituteSchema = z.object({
  instituteName: z.string().trim().min(2).max(120),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .min(2)
    .max(50)
    .regex(/^[a-z0-9-]+$/, "Only lowercase letters, numbers and hyphens")
    .refine((s) => !RESERVED_SLUGS.includes(s), "This slug is reserved"),
  name: nameSchema,
  email: emailSchema,
  password: passwordSchema,
});

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1).max(128),
});

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1).max(128),
    newPassword: passwordSchema,
  })
  .refine((d) => d.currentPassword !== d.newPassword, {
    message: "New password must be different from the current one",
    path: ["newPassword"],
  });

export type RegisterInstituteInput = z.infer<typeof registerInstituteSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;
