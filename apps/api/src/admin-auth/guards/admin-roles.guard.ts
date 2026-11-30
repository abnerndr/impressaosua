import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import type { AdminRole } from "@prisma/client";
import type { Request } from "express";
import type { AdminRequestUser } from "../admin-auth.types";
import {
  REQUIRE_QUOTE_ALERTS_KEY,
  ROLES_KEY,
} from "../decorators/roles.decorator";

@Injectable()
export class AdminRolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const request = context
      .switchToHttp()
      .getRequest<Request & { admin?: AdminRequestUser }>();

    const admin = request.admin;
    if (!admin) {
      throw new ForbiddenException("Não autenticado");
    }

    const requiredRoles = this.reflector.getAllAndOverride<AdminRole[]>(
      ROLES_KEY,
      [context.getHandler(), context.getClass()],
    );

    if (requiredRoles?.length && !requiredRoles.includes(admin.role)) {
      throw new ForbiddenException(
        `Permissão insuficiente. Requer: ${requiredRoles.join(" ou ")}`,
      );
    }

    const requireQuoteAlerts = this.reflector.getAllAndOverride<boolean>(
      REQUIRE_QUOTE_ALERTS_KEY,
      [context.getHandler(), context.getClass()],
    );

    if (requireQuoteAlerts && !admin.receiveQuoteAlerts) {
      throw new ForbiddenException(
        "Usuário sem permissão receive_quote_alerts",
      );
    }

    return true;
  }
}
