import { Injectable, UnauthorizedException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { sign, verify, type JwtPayload } from "jsonwebtoken";

export const CUSTOMER_COOKIE_NAME = "impressaosua_customer_session";

export interface CustomerJwtPayload {
  sub: string;
  email: string;
  typ: "customer";
}

@Injectable()
export class CustomerJwtService {
  constructor(private readonly config: ConfigService) {}

  signCustomer(customer: { id: string; email: string }): string {
    const secret = this.jwtSecret();
    const expiresIn =
      this.config.get<string>("CUSTOMER_JWT_EXPIRES_IN") ?? "7d";
    return sign(
      {
        sub: customer.id,
        email: customer.email,
        typ: "customer",
      } satisfies CustomerJwtPayload,
      secret,
      // jsonwebtoken tipa expiresIn com branded StringValue; string literal env é válida em runtime
      { expiresIn: expiresIn as `${number}d` | `${number}h` | `${number}s` },
    );
  }

  verifyCustomer(token: string): CustomerJwtPayload {
    try {
      const decoded = verify(token, this.jwtSecret()) as JwtPayload &
        Partial<CustomerJwtPayload>;
      if (
        decoded.typ !== "customer" ||
        typeof decoded.sub !== "string" ||
        typeof decoded.email !== "string"
      ) {
        throw new UnauthorizedException("Token de cliente inválido");
      }
      return {
        sub: decoded.sub,
        email: decoded.email,
        typ: "customer",
      };
    } catch (error) {
      if (error instanceof UnauthorizedException) {
        throw error;
      }
      throw new UnauthorizedException("Sessão expirada ou inválida");
    }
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
      this.config.get<string>("CUSTOMER_COOKIE_MAX_AGE_DAYS") ?? "7",
    );
    return {
      httpOnly: true,
      secure,
      sameSite: "lax",
      path: "/",
      maxAge: Math.max(1, maxAgeDays) * 24 * 60 * 60 * 1000,
    };
  }

  private jwtSecret(): string {
    const secret = this.config.get<string>("CUSTOMER_JWT_SECRET");
    if (!secret || secret.length < 16) {
      throw new UnauthorizedException(
        "CUSTOMER_JWT_SECRET ausente ou curto demais (mín. 16 chars)",
      );
    }
    return secret;
  }
}
