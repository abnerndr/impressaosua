import { createPublicKey, createVerify } from "node:crypto";
import { Injectable, UnauthorizedException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import type { OAuthProfile, OAuthProvider } from "./oauth-provider.interface";

interface AppleJwksKey {
  kty: string;
  kid: string;
  use?: string;
  alg?: string;
  n: string;
  e: string;
}

interface AppleJwks {
  keys: AppleJwksKey[];
}

interface AppleIdTokenPayload {
  sub?: string;
  email?: string;
  email_verified?: boolean | string;
  aud?: string;
  iss?: string;
  exp?: number;
  iat?: number;
}

/**
 * Adapter Sign in with Apple.
 * Fluxo web típico: o front envia `identityToken`; validamos assinatura JWKS + aud/iss.
 * Authorization code exchange fica disponível para App Store / native se necessário.
 */
@Injectable()
export class AppleOAuthProvider implements OAuthProvider {
  readonly provider = "apple" as const;

  private jwksCache: { keys: AppleJwksKey[]; fetchedAt: number } | null = null;

  constructor(private readonly config: ConfigService) {}

  getAuthorizationUrl(state: string): string {
    const clientId = this.require("APPLE_CLIENT_ID");
    const redirectUri = this.require("APPLE_REDIRECT_URI");
    const params = new URLSearchParams({
      client_id: clientId,
      redirect_uri: redirectUri,
      response_type: "code id_token",
      response_mode: "form_post",
      scope: "name email",
      state,
    });
    return `https://appleid.apple.com/auth/authorize?${params.toString()}`;
  }

  async exchangeAuthorizationCode(code: string): Promise<OAuthProfile> {
    // Apple exige client_secret JWT (ES256) assinado com a chave .p8.
    // Em T03 o caminho principal é verifyIdToken via form_post / Apple JS.
    // Mantemos o método para o contrato; use id_token do form_post quando disponível.
    void code;
    throw new UnauthorizedException(
      "Exchange de code Apple requer APPLE_PRIVATE_KEY + team/key id. Prefira identityToken no callback form_post.",
    );
  }

  async verifyIdToken(idToken: string): Promise<OAuthProfile> {
    const clientId = this.require("APPLE_CLIENT_ID");
    const parts = idToken.split(".");
    if (parts.length !== 3) {
      throw new UnauthorizedException("identityToken Apple malformado");
    }

    const [headerB64, payloadB64, signatureB64] = parts as [
      string,
      string,
      string,
    ];
    const header = JSON.parse(base64UrlDecode(headerB64).toString("utf8")) as {
      kid?: string;
      alg?: string;
    };
    const payload = JSON.parse(
      base64UrlDecode(payloadB64).toString("utf8"),
    ) as AppleIdTokenPayload;

    if (header.alg !== "RS256" || !header.kid) {
      throw new UnauthorizedException("Cabeçalho do token Apple inválido");
    }

    const key = await this.findKey(header.kid);
    if (!key) {
      throw new UnauthorizedException("Chave JWKS Apple não encontrada");
    }

    const valid = verifyRs256(
      `${headerB64}.${payloadB64}`,
      signatureB64,
      key,
    );
    if (!valid) {
      throw new UnauthorizedException("Assinatura do token Apple inválida");
    }

    if (payload.iss !== "https://appleid.apple.com") {
      throw new UnauthorizedException("Issuer Apple inválido");
    }
    if (payload.aud !== clientId) {
      throw new UnauthorizedException("Audiência do token Apple inválida");
    }
    if (!payload.exp || payload.exp * 1000 < Date.now()) {
      throw new UnauthorizedException("Token Apple expirado");
    }
    if (!payload.sub) {
      throw new UnauthorizedException("Token Apple sem subject");
    }

    const email = payload.email?.toLowerCase();
    if (!email) {
      throw new UnauthorizedException(
        "Token Apple sem e-mail — peça escopo email ou use conta que compartilhe e-mail",
      );
    }

    const verified =
      payload.email_verified === true ||
      payload.email_verified === "true" ||
      payload.email_verified === undefined;

    if (!verified) {
      throw new UnauthorizedException("E-mail Apple não verificado");
    }

    return {
      provider: "apple",
      providerUserId: payload.sub,
      email,
      name: null,
      emailVerified: true,
    };
  }

  private async findKey(kid: string): Promise<AppleJwksKey | undefined> {
    const now = Date.now();
    if (!this.jwksCache || now - this.jwksCache.fetchedAt > 60 * 60 * 1000) {
      const response = await fetch("https://appleid.apple.com/auth/keys");
      if (!response.ok) {
        throw new UnauthorizedException("Falha ao buscar JWKS da Apple");
      }
      const json = (await response.json()) as AppleJwks;
      this.jwksCache = { keys: json.keys, fetchedAt: now };
    }
    return this.jwksCache.keys.find((k) => k.kid === kid);
  }

  private require(key: string): string {
    const value = this.config.get<string>(key);
    if (!value) {
      throw new UnauthorizedException(
        `Credencial Apple ausente: defina ${key} (ver docs/auth-google-apple.md)`,
      );
    }
    return value;
  }
}

function base64UrlDecode(input: string): Buffer {
  const padded = input.replace(/-/g, "+").replace(/_/g, "/");
  const pad = padded.length % 4 === 0 ? "" : "=".repeat(4 - (padded.length % 4));
  return Buffer.from(padded + pad, "base64");
}

function verifyRs256(
  signingInput: string,
  signatureB64: string,
  jwk: AppleJwksKey,
): boolean {
  const keyObject = createPublicKey({
    key: {
      kty: jwk.kty,
      n: jwk.n,
      e: jwk.e,
    },
    format: "jwk",
  });
  const verifier = createVerify("RSA-SHA256");
  verifier.update(signingInput);
  verifier.end();
  return verifier.verify(keyObject, base64UrlDecode(signatureB64));
}
