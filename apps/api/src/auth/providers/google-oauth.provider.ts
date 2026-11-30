import { Injectable, UnauthorizedException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import type { OAuthProfile, OAuthProvider } from "./oauth-provider.interface";

interface GoogleTokenResponse {
  access_token?: string;
  id_token?: string;
  error?: string;
  error_description?: string;
}

interface GoogleIdTokenPayload {
  sub?: string;
  email?: string;
  email_verified?: boolean | string;
  name?: string;
  aud?: string;
  iss?: string;
  exp?: number;
}

/**
 * Adapter Google OAuth 2.0 / OpenID Connect.
 * - Redirect: authorization code → token endpoint → id_token
 * - Front (GIS): verifica id_token via tokeninfo
 */
@Injectable()
export class GoogleOAuthProvider implements OAuthProvider {
  readonly provider = "google" as const;

  constructor(private readonly config: ConfigService) {}

  getAuthorizationUrl(state: string): string {
    const clientId = this.require("GOOGLE_CLIENT_ID");
    const redirectUri = this.require("GOOGLE_REDIRECT_URI");
    const params = new URLSearchParams({
      client_id: clientId,
      redirect_uri: redirectUri,
      response_type: "code",
      scope: "openid email profile",
      access_type: "online",
      include_granted_scopes: "true",
      state,
      prompt: "select_account",
    });
    return `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
  }

  async exchangeAuthorizationCode(code: string): Promise<OAuthProfile> {
    const clientId = this.require("GOOGLE_CLIENT_ID");
    const clientSecret = this.require("GOOGLE_CLIENT_SECRET");
    const redirectUri = this.require("GOOGLE_REDIRECT_URI");

    const body = new URLSearchParams({
      code,
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uri: redirectUri,
      grant_type: "authorization_code",
    });

    const response = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body,
    });

    const json = (await response.json()) as GoogleTokenResponse;
    if (!response.ok || !json.id_token) {
      throw new UnauthorizedException(
        json.error_description ?? json.error ?? "Falha ao trocar code Google",
      );
    }

    return this.verifyIdToken(json.id_token);
  }

  async verifyIdToken(idToken: string): Promise<OAuthProfile> {
    const clientId = this.require("GOOGLE_CLIENT_ID");
    const url = new URL("https://oauth2.googleapis.com/tokeninfo");
    url.searchParams.set("id_token", idToken);

    const response = await fetch(url);
    const payload = (await response.json()) as GoogleIdTokenPayload & {
      error?: string;
      error_description?: string;
    };

    if (!response.ok || payload.error) {
      throw new UnauthorizedException(
        payload.error_description ?? payload.error ?? "id_token Google inválido",
      );
    }

    if (payload.aud !== clientId) {
      throw new UnauthorizedException("Audiência do id_token Google inválida");
    }

    const verified =
      payload.email_verified === true || payload.email_verified === "true";
    if (!payload.sub || !payload.email || !verified) {
      throw new UnauthorizedException(
        "Perfil Google incompleto ou e-mail não verificado",
      );
    }

    return {
      provider: "google",
      providerUserId: payload.sub,
      email: payload.email.toLowerCase(),
      name: payload.name ?? null,
      emailVerified: true,
    };
  }

  private require(key: string): string {
    const value = this.config.get<string>(key);
    if (!value) {
      throw new UnauthorizedException(
        `Credencial Google ausente: defina ${key} (ver docs/auth-google-apple.md)`,
      );
    }
    return value;
  }
}
