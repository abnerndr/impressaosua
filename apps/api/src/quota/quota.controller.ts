import { Controller, Get, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import {
  CUSTOMER_COOKIE_NAME,
  CustomerJwtService,
} from "../auth/customer-jwt.service";
import { AuthService } from "../auth/auth.service";
import { ANON_COOKIE_NAME } from "./anon-session-cookie.service";
import { QuotaService } from "./quota.service";

/**
 * Status de cota (server-side). Garante cookie anônimo HTTP-only assinado.
 * A geração em si (T06) deve chamar `QuotaService.authorizeGenerationOrThrow`.
 */
@Controller("quota")
export class QuotaController {
  constructor(
    private readonly quota: QuotaService,
    private readonly jwt: CustomerJwtService,
    private readonly auth: AuthService,
  ) {}

  @Get("status")
  async status(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const customerId = await this.tryCustomerId(req);
    const cookies = (
      req as Request & { cookies?: Record<string, string> }
    ).cookies;
    const anonSigned = cookies?.[ANON_COOKIE_NAME];
    const clientIp = this.clientIp(req);

    const decision = await this.quota.checkQuota({
      customerId,
      anonymousSessionToken: anonSigned,
      clientIp,
    });

    if (!customerId && decision.anonymousSessionToken) {
      res.cookie(
        ANON_COOKIE_NAME,
        this.quota.signedAnonymousCookie(decision.anonymousSessionToken),
        this.quota.anonymousCookieOptions(),
      );
    }

    return {
      allowed: decision.allowed,
      code: decision.code,
      message: decision.message,
      generationsUsed: decision.generationsUsed,
      generationsLimit: decision.generationsLimit,
    };
  }

  private async tryCustomerId(req: Request): Promise<string | null> {
    const cookies = (
      req as Request & { cookies?: Record<string, string> }
    ).cookies;
    const token =
      cookies?.[CUSTOMER_COOKIE_NAME] ??
      (req.headers.authorization?.startsWith("Bearer ")
        ? req.headers.authorization.slice("Bearer ".length).trim()
        : null);
    if (!token) {
      return null;
    }
    try {
      const payload = this.jwt.verifyCustomer(token);
      const customer = await this.auth.getCustomerById(payload.sub);
      return customer?.id ?? null;
    } catch {
      return null;
    }
  }

  private clientIp(req: Request): string | null {
    const forwarded = req.headers["x-forwarded-for"];
    if (typeof forwarded === "string" && forwarded.length > 0) {
      return forwarded.split(",")[0]?.trim() ?? null;
    }
    return req.ip ?? req.socket.remoteAddress ?? null;
  }
}
