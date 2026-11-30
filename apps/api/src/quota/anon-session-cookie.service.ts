import { Injectable, UnauthorizedException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

/** Cookie HTTP-only assinado da sessão anônima (cota de 2 artes). */
export const ANON_COOKIE_NAME = "impressaosua_anon_session";

/**
 * Valor do cookie: `<rawToken>.<hmacHex>`.
 * O rawToken é hasheado (SHA-256) antes de persistir em `anonymous_sessions`.
 */
@Injectable()
export class AnonSessionCookieService {
  constructor(private readonly config: ConfigService) {}

  createSignedToken(): { rawToken: string; signedCookie: string } {
    const rawToken = randomBytes(32).toString("base64url");
    return { rawToken, signedCookie: this.sign(rawToken) };
  }

  sign(rawToken: string): string {
    return `${rawToken}.${this.hmac(rawToken)}`;
  }

  /**
   * Extrai e valida o token cru a partir do cookie assinado.
   * Retorna null se ausente/inválido (não lança — visitante novo recebe cookie novo).
   */
  parseSignedCookie(signed: string | undefined | null): string | null {
    if (!signed || typeof signed !== "string") {
      return null;
    }
    const sep = signed.lastIndexOf(".");
    if (sep <= 0 || sep === signed.length - 1) {
      return null;
    }
    const rawToken = signed.slice(0, sep);
    const signature = signed.slice(sep + 1);
    if (rawToken.length < 8 || signature.length < 16) {
      return null;
    }
    const expected = this.hmac(rawToken);
    try {
      const a = Buffer.from(signature, "hex");
      const b = Buffer.from(expected, "hex");
      if (a.length !== b.length || !timingSafeEqual(a, b)) {
        return null;
      }
    } catch {
      return null;
    }
    return rawToken;
  }

  cookieOptions(): {
    httpOnly: true;
    secure: boolean;
    sameSite: "lax";
    path: string;
    maxAge: number;
  } {
    const secure =
      this.config.get<string>("NODE_ENV") === "production" ||
      this.config.get<string>("COOKIE_SECURE") === "true";
    const maxAgeDays = Number(
      this.config.get<string>("ANON_COOKIE_MAX_AGE_DAYS") ?? "30",
    );
    return {
      httpOnly: true,
      secure,
      sameSite: "lax",
      path: "/",
      maxAge: Math.max(1, maxAgeDays) * 24 * 60 * 60 * 1000,
    };
  }

  /** Exposto para testes / falhas explícitas de configuração. */
  requireSigningSecret(): string {
    const secret =
      this.config.get<string>("ANON_SESSION_SECRET") ??
      this.config.get<string>("CUSTOMER_JWT_SECRET");
    if (!secret || secret.length < 16) {
      throw new UnauthorizedException(
        "ANON_SESSION_SECRET/CUSTOMER_JWT_SECRET ausente ou curto demais (mín. 16)",
      );
    }
    return secret;
  }

  private hmac(rawToken: string): string {
    return createHmac("sha256", this.requireSigningSecret())
      .update(rawToken)
      .digest("hex");
  }
}
