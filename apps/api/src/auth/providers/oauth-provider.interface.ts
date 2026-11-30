import type { AuthProvider } from "@prisma/client";

/** Perfil normalizado retornado por qualquer provedor OAuth. */
export interface OAuthProfile {
  provider: AuthProvider;
  providerUserId: string;
  email: string;
  name: string | null;
  emailVerified: boolean;
}

/**
 * Contrato dos adapters OAuth (Google / Apple).
 * Implementações reais falam com o provedor; mocks servem testes e AUTH_OAUTH_MODE=mock.
 */
export interface OAuthProvider {
  readonly provider: AuthProvider;

  /** URL de autorização (fluxo redirect). Retorna null se o provedor só usa id_token no front. */
  getAuthorizationUrl(state: string): string | null;

  /** Troca `code` do redirect por perfil. */
  exchangeAuthorizationCode(code: string): Promise<OAuthProfile>;

  /** Valida id_token / identity token emitido no cliente (GIS / Apple JS). */
  verifyIdToken(idToken: string): Promise<OAuthProfile>;
}

export const OAUTH_PROVIDERS = Symbol("OAUTH_PROVIDERS");
