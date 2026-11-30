import {
  Body,
  Controller,
  Get,
  HttpCode,
  NotFoundException,
  Post,
  Query,
  Req,
  Res,
  UseGuards,
} from "@nestjs/common";
import type { Request, Response } from "express";
import { AuthService } from "./auth.service";
import { CustomerAuthGuard } from "./customer-auth.guard";
import { CurrentCustomer } from "./current-customer.decorator";
import {
  CUSTOMER_COOKIE_NAME,
  CustomerJwtService,
} from "./customer-jwt.service";
import { AppleIdTokenLoginDto } from "./dto/apple-id-token.dto";
import { GoogleIdTokenLoginDto } from "./dto/google-id-token.dto";
import { MockLoginDto } from "./dto/mock-login.dto";
import { SyncLocalHistoryDto } from "./dto/sync-local-history.dto";

@Controller("auth")
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly jwt: CustomerJwtService,
  ) {}

  /** Inicia OAuth Google (redirect). */
  @Get("google")
  googleStart(@Res() res: Response, @Query("state") state?: string) {
    const oauthState = state || this.auth.createOAuthState();
    const url = this.auth.getProvider("google").getAuthorizationUrl(oauthState);
    if (!url) {
      throw new NotFoundException("Google OAuth redirect indisponível");
    }
    return res.redirect(url);
  }

  /** Callback redirect Google (authorization code). */
  @Get("google/callback")
  async googleCallback(
    @Query("code") code: string | undefined,
    @Query("error") error: string | undefined,
    @Res() res: Response,
  ) {
    if (error || !code) {
      return res.redirect(
        `${this.auth.webOrigin()}/login?error=${encodeURIComponent(error ?? "missing_code")}`,
      );
    }

    const profile = await this.auth
      .getProvider("google")
      .exchangeAuthorizationCode(code);
    const customer = await this.auth.loginWithProfile(profile);
    this.setSessionCookie(res, customer.id, customer.email);
    return res.redirect(`${this.auth.webOrigin()}/minhas-artes?synced=pending`);
  }

  /**
   * Login Google via id_token (Google Identity Services / One Tap).
   * Útil no front sem redirect full-page.
   */
  @Post("google/token")
  @HttpCode(200)
  async googleToken(
    @Body() body: GoogleIdTokenLoginDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    const profile = await this.auth
      .getProvider("google")
      .verifyIdToken(body.idToken);
    const customer = await this.auth.loginWithProfile(profile);
    this.setSessionCookie(res, customer.id, customer.email);
    return { customer: this.auth.toSession(customer) };
  }

  /** Inicia Sign in with Apple (redirect form_post). */
  @Get("apple")
  appleStart(@Res() res: Response, @Query("state") state?: string) {
    const oauthState = state || this.auth.createOAuthState();
    const url = this.auth.getProvider("apple").getAuthorizationUrl(oauthState);
    if (!url) {
      throw new NotFoundException("Apple OAuth redirect indisponível");
    }
    return res.redirect(url);
  }

  /**
   * Callback Apple (form_post com `id_token`) — sem DTO Zod rígido
   * porque o payload da Apple usa snake_case e campos extras (state, user).
   */
  @Post("apple/callback")
  async appleCallback(@Req() req: Request, @Res() res: Response) {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const idToken =
      (typeof body.id_token === "string" ? body.id_token : undefined) ??
      (typeof body.idToken === "string" ? body.idToken : undefined);

    let fullName: string | undefined;
    if (typeof body.user === "string") {
      try {
        const parsed = JSON.parse(body.user) as {
          name?: { firstName?: string; lastName?: string };
        };
        const parts = [parsed.name?.firstName, parsed.name?.lastName].filter(
          Boolean,
        );
        if (parts.length > 0) {
          fullName = parts.join(" ");
        }
      } catch {
        // ignora JSON de nome inválido
      }
    }

    if (!idToken) {
      return res.redirect(
        `${this.auth.webOrigin()}/login?error=missing_apple_token`,
      );
    }

    const profile = await this.auth.getProvider("apple").verifyIdToken(idToken);
    if (fullName && !profile.name) {
      profile.name = fullName;
    }

    const customer = await this.auth.loginWithProfile(profile);
    this.setSessionCookie(res, customer.id, customer.email);
    return res.redirect(`${this.auth.webOrigin()}/minhas-artes?synced=pending`);
  }

  /** Login via identity token Apple (JSON, SPA). */
  @Post("apple/token")
  @HttpCode(200)
  async appleToken(
    @Body() body: AppleIdTokenLoginDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    const profile = await this.auth
      .getProvider("apple")
      .verifyIdToken(body.idToken);
    if (body.fullName && !profile.name) {
      profile.name = body.fullName;
    }
    const customer = await this.auth.loginWithProfile(profile);
    this.setSessionCookie(res, customer.id, customer.email);
    return { customer: this.auth.toSession(customer) };
  }

  /**
   * Login mock (somente AUTH_OAUTH_MODE=mock).
   * Aceita o mesmo formato de token dos MockOAuthProvider ou campos explícitos.
   */
  @Post("mock/login")
  @HttpCode(200)
  async mockLogin(
    @Body() body: MockLoginDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    if (!this.auth.isMockMode()) {
      throw new NotFoundException("Mock login desabilitado");
    }

    const providerUserId =
      body.providerUserId ?? `mock-${body.provider}-${body.email}`;
    const customer = await this.auth.loginWithProfile({
      provider: body.provider,
      providerUserId,
      email: body.email.toLowerCase(),
      name: body.name ?? null,
      emailVerified: true,
    });
    this.setSessionCookie(res, customer.id, customer.email);
    return { customer: this.auth.toSession(customer) };
  }

  @Get("me")
  @UseGuards(CustomerAuthGuard)
  me(
    @CurrentCustomer()
    customer: {
      id: string;
      email: string;
      name: string | null;
      authProvider: "google" | "apple";
      hasPurchased: boolean;
    },
  ) {
    return { customer };
  }

  @Post("logout")
  @HttpCode(200)
  logout(@Res({ passthrough: true }) res: Response) {
    res.clearCookie(CUSTOMER_COOKIE_NAME, {
      path: "/",
      httpOnly: true,
      sameSite: "lax",
      secure: this.jwt.cookieOptions().secure,
    });
    return { ok: true };
  }

  /**
   * Após login: vincula IDs locais / sessão anônima às artes do cliente no PostgreSQL.
   */
  @Post("sync-local-history")
  @HttpCode(200)
  @UseGuards(CustomerAuthGuard)
  async syncLocalHistory(
    @CurrentCustomer()
    customer: {
      id: string;
    },
    @Body() body: SyncLocalHistoryDto,
  ) {
    const result = await this.auth.syncLocalHistory(customer.id, {
      artProjectIds: body.artProjectIds,
      anonymousSessionToken: body.anonymousSessionToken,
    });
    return result;
  }

  /** Lista artes do cliente autenticado (aceite `/minhas-artes`). */
  @Get("my-arts")
  @UseGuards(CustomerAuthGuard)
  async myArts(@CurrentCustomer() customer: { id: string }) {
    const projects = await this.auth.listCustomerArts(customer.id);
    return { projects };
  }

  private setSessionCookie(
    res: Response,
    customerId: string,
    email: string,
  ): void {
    const token = this.jwt.signCustomer({ id: customerId, email });
    res.cookie(CUSTOMER_COOKIE_NAME, token, this.jwt.cookieOptions());
  }
}
