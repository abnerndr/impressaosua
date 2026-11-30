import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";
import { ConfigService } from "@nestjs/config";
import type { Request } from "express";
import { PrismaService } from "../../prisma/prisma.service";
import {
  ADMIN_COOKIE_NAME,
  ADMIN_PRE_2FA_COOKIE_NAME,
  type AdminJwtPayload,
  type AdminRequestUser,
} from "../admin-auth.types";

@Injectable()
export class AdminAuthGuard implements CanActivate {
  constructor(
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context
      .switchToHttp()
      .getRequest<Request & { admin?: AdminRequestUser }>();

    const token = this.extractToken(request);
    if (!token) {
      throw new UnauthorizedException("Token de autenticação ausente");
    }

    let payload: AdminJwtPayload;
    try {
      payload = await this.jwt.verifyAsync<AdminJwtPayload>(token, {
        secret: this.config.getOrThrow<string>("ADMIN_JWT_SECRET"),
      });
    } catch {
      throw new UnauthorizedException("Token inválido ou expirado");
    }

    if (
      payload.purpose !== "admin_pre_2fa" &&
      payload.purpose !== "admin_session"
    ) {
      throw new UnauthorizedException("Token com propósito inválido");
    }

    const user = await this.prisma.adminUser.findUnique({
      where: { id: payload.sub },
    });

    if (!user || !user.active) {
      throw new UnauthorizedException("Conta inativa ou inexistente");
    }

    request.admin = {
      id: user.id,
      email: user.email,
      role: user.role,
      receiveQuoteAlerts: user.receiveQuoteAlerts,
      purpose: payload.purpose,
      name: user.name,
      totpEnabled: user.totpEnabled,
      active: user.active,
    };

    return true;
  }

  private extractToken(request: Request): string | undefined {
    const auth = request.headers.authorization;
    if (auth?.startsWith("Bearer ")) {
      return auth.slice("Bearer ".length).trim();
    }

    const cookies = request.cookies as Record<string, string> | undefined;
    return (
      cookies?.[ADMIN_COOKIE_NAME] ?? cookies?.[ADMIN_PRE_2FA_COOKIE_NAME]
    );
  }
}
