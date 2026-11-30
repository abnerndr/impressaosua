import {
  Body,
  Controller,
  Get,
  HttpCode,
  Post,
  Res,
  UseGuards,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import type { Response } from "express";
import { AdminAuthService } from "./admin-auth.service";
import {
  ADMIN_COOKIE_NAME,
  ADMIN_PRE_2FA_COOKIE_NAME,
  type AdminRequestUser,
} from "./admin-auth.types";
import { CurrentAdmin } from "./decorators/current-admin.decorator";
import { AdminLoginDto, AdminTotpCodeDto } from "./dto/admin-auth.dto";
import { AdminAuthGuard } from "./guards/admin-auth.guard";
import { AdminSessionGuard } from "./guards/admin-session.guard";

@Controller("admin/auth")
export class AdminAuthController {
  constructor(
    private readonly auth: AdminAuthService,
    private readonly config: ConfigService,
  ) {}

  @Post("login")
  @HttpCode(200)
  async login(
    @Body() body: AdminLoginDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.auth.login(body.email, body.password);
    this.clearSessionCookie(res);
    this.setCookie(res, ADMIN_PRE_2FA_COOKIE_NAME, result.preAuthToken, {
      maxAgeMs: 10 * 60 * 1000,
    });
    return result;
  }

  @Post("2fa/setup")
  @UseGuards(AdminAuthGuard)
  async setup2fa(@CurrentAdmin() admin: AdminRequestUser) {
    return this.auth.setupTotp(admin);
  }

  @Post("2fa/confirm")
  @HttpCode(200)
  @UseGuards(AdminAuthGuard)
  async confirm2fa(
    @CurrentAdmin() admin: AdminRequestUser,
    @Body() body: AdminTotpCodeDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.auth.confirmTotp(admin, body.code);
    this.clearPre2faCookie(res);
    this.setCookie(res, ADMIN_COOKIE_NAME, result.accessToken, {
      maxAgeMs: 8 * 60 * 60 * 1000,
    });
    return result;
  }

  @Post("2fa/verify")
  @HttpCode(200)
  @UseGuards(AdminAuthGuard)
  async verify2fa(
    @CurrentAdmin() admin: AdminRequestUser,
    @Body() body: AdminTotpCodeDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.auth.verifyTotp(admin, body.code);
    this.clearPre2faCookie(res);
    this.setCookie(res, ADMIN_COOKIE_NAME, result.accessToken, {
      maxAgeMs: 8 * 60 * 60 * 1000,
    });
    return result;
  }

  @Get("me")
  @UseGuards(AdminAuthGuard, AdminSessionGuard)
  async me(@CurrentAdmin() admin: AdminRequestUser) {
    return this.auth.me(admin);
  }

  @Post("logout")
  @HttpCode(200)
  logout(@Res({ passthrough: true }) res: Response) {
    this.clearSessionCookie(res);
    this.clearPre2faCookie(res);
    return { ok: true };
  }

  private setCookie(
    res: Response,
    name: string,
    value: string,
    opts: { maxAgeMs: number },
  ) {
    const secure = this.config.get<string>("NODE_ENV") === "production";
    res.cookie(name, value, {
      httpOnly: true,
      sameSite: "lax",
      secure,
      path: "/",
      maxAge: opts.maxAgeMs,
    });
  }

  private clearSessionCookie(res: Response) {
    res.clearCookie(ADMIN_COOKIE_NAME, { path: "/" });
  }

  private clearPre2faCookie(res: Response) {
    res.clearCookie(ADMIN_PRE_2FA_COOKIE_NAME, { path: "/" });
  }
}
