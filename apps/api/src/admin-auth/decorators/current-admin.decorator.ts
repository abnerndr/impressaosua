import { createParamDecorator, type ExecutionContext } from "@nestjs/common";
import type { Request } from "express";
import type { AdminRequestUser } from "../admin-auth.types";

export const CurrentAdmin = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): AdminRequestUser => {
    const request = ctx.switchToHttp().getRequest<Request & { admin?: AdminRequestUser }>();
    if (!request.admin) {
      throw new Error("CurrentAdmin usado sem AdminAuthGuard");
    }
    return request.admin;
  },
);
