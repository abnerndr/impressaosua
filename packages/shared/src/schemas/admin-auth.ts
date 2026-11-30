import { z } from "zod";

export const adminRoleSchema = z.enum(["ADMIN", "COMMERCIAL"]);
export type AdminRole = z.infer<typeof adminRoleSchema>;

export const adminLoginSchema = z.object({
  email: z.string().email().max(255),
  password: z.string().min(8).max(128),
});
export type AdminLogin = z.infer<typeof adminLoginSchema>;

export const adminTotpCodeSchema = z.object({
  code: z
    .string()
    .regex(/^\d{6}$/, "Código TOTP deve ter 6 dígitos"),
});
export type AdminTotpCode = z.infer<typeof adminTotpCodeSchema>;

export const adminUserPublicSchema = z.object({
  id: z.string(),
  name: z.string(),
  email: z.string().email(),
  whatsapp: z.string().nullable().optional(),
  role: adminRoleSchema,
  receiveQuoteAlerts: z.boolean(),
  totpEnabled: z.boolean(),
  active: z.boolean(),
  createdAt: z.string().optional(),
  updatedAt: z.string().optional(),
});
export type AdminUserPublic = z.infer<typeof adminUserPublicSchema>;

export const createAdminUserSchema = z.object({
  name: z.string().min(2).max(120),
  email: z.string().email().max(255),
  password: z.string().min(8).max(128),
  whatsapp: z.string().min(10).max(20).optional().nullable(),
  role: adminRoleSchema.default("COMMERCIAL"),
  receiveQuoteAlerts: z.boolean().default(true),
  active: z.boolean().default(true),
});
export type CreateAdminUser = z.infer<typeof createAdminUserSchema>;

export const updateAdminUserSchema = z
  .object({
    name: z.string().min(2).max(120).optional(),
    email: z.string().email().max(255).optional(),
    password: z.string().min(8).max(128).optional(),
    whatsapp: z.string().min(10).max(20).nullable().optional(),
    role: adminRoleSchema.optional(),
    receiveQuoteAlerts: z.boolean().optional(),
    active: z.boolean().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "Informe ao menos um campo para atualizar",
  });
export type UpdateAdminUser = z.infer<typeof updateAdminUserSchema>;

/** Status retornado após login com senha válida. */
export const adminLoginStatusSchema = z.enum([
  "SETUP_2FA_REQUIRED",
  "VERIFY_2FA_REQUIRED",
]);
export type AdminLoginStatus = z.infer<typeof adminLoginStatusSchema>;
