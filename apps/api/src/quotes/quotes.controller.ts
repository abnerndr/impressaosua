import { Body, Controller, Post, Req } from "@nestjs/common";
import type { Request } from "express";
import { AuthService } from "../auth/auth.service";
import {
  CUSTOMER_COOKIE_NAME,
  CustomerJwtService,
} from "../auth/customer-jwt.service";
import { ANON_COOKIE_NAME } from "../quota/anon-session-cookie.service";
import { CreateQuoteDto } from "./create-quote.dto";
import { QuotesService } from "./quotes.service";

@Controller("quotes")
export class QuotesController {
  constructor(
    private readonly quotes: QuotesService,
    private readonly jwt: CustomerJwtService,
    private readonly auth: AuthService,
  ) {}

  @Post()
  async create(@Body() body: CreateQuoteDto, @Req() req: Request) {
    return this.quotes.createCheckout({
      body,
      customerId: await this.tryCustomerId(req),
      anonymousSessionToken: this.anonCookie(req),
    });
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

  private anonCookie(req: Request): string | null {
    const cookies = (
      req as Request & { cookies?: Record<string, string> }
    ).cookies;
    return cookies?.[ANON_COOKIE_NAME] ?? null;
  }
}
