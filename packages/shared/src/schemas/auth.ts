import { z } from "zod";

export const authProviderSchema = z.enum(["google", "apple"]);
export type AuthProviderName = z.infer<typeof authProviderSchema>;

/** Payload enviado pelo front após login para migrar artes anônimas. */
export const syncLocalHistorySchema = z.object({
  /** IDs de `art_projects` criados enquanto anônimo (referência local/backend). */
  artProjectIds: z.array(z.string().min(1)).max(50).optional().default([]),
  /**
   * Token cru da sessão anônima (cookie/localStorage).
   * O backend hasheia e vincula projetos + marca a sessão como migrada.
   */
  anonymousSessionToken: z.string().min(8).max(512).optional(),
});

export type SyncLocalHistoryInput = z.infer<typeof syncLocalHistorySchema>;

export const customerSessionSchema = z.object({
  id: z.string(),
  email: z.string().email(),
  name: z.string().nullable(),
  authProvider: authProviderSchema,
  hasPurchased: z.boolean(),
});

export type CustomerSession = z.infer<typeof customerSessionSchema>;

/** Login mock/dev — só quando AUTH_OAUTH_MODE=mock. */
export const mockLoginSchema = z.object({
  provider: authProviderSchema,
  email: z.string().email(),
  name: z.string().min(1).max(200).optional(),
  providerUserId: z.string().min(1).max(200).optional(),
});

export type MockLoginInput = z.infer<typeof mockLoginSchema>;

/** Callback Google via id_token (GIS One Tap / credential). */
export const googleIdTokenLoginSchema = z.object({
  idToken: z.string().min(20),
});

export type GoogleIdTokenLoginInput = z.infer<typeof googleIdTokenLoginSchema>;

/** Callback Apple via identity token (Sign in with Apple JS). */
export const appleIdTokenLoginSchema = z.object({
  idToken: z.string().min(20),
  /** Nome só vem na primeira autorização Apple. */
  fullName: z.string().min(1).max(200).optional(),
});

export type AppleIdTokenLoginInput = z.infer<typeof appleIdTokenLoginSchema>;
