import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from "@nestjs/common";
import type { Request } from "express";
import type {
  AdminRequestUser,
  AdminTokenPurpose,
} from "../admin-auth.types";

/** Exige JWT com purpose=admin_session (2FA concluído). */
@Injectable()
export class AdminSessionGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context
      .switchToHttp()
      .getRequest<Request & { admin?: AdminRequestUser }>();

    if (!request.admin) {
      throw new UnauthorizedException("Não autenticado");
    }

    if (request.admin.purpose !== ("admin_session" satisfies AdminTokenPurpose)) {
      throw new UnauthorizedException(
        "2FA obrigatório: conclua a verificação TOTP antes de acessar rotas administrativas",
      );
    }

    return true;
  }
}
