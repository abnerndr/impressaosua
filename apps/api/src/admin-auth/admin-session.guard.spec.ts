import { UnauthorizedException } from "@nestjs/common";
import type { ExecutionContext } from "@nestjs/common";
import { AdminRole } from "@prisma/client";
import { describe, expect, it } from "vitest";
import type { AdminRequestUser } from "./admin-auth.types";
import { AdminSessionGuard } from "./guards/admin-session.guard";

describe("AdminSessionGuard", () => {
  const guard = new AdminSessionGuard();

  function ctx(admin?: AdminRequestUser): ExecutionContext {
    return {
      switchToHttp: () => ({
        getRequest: () => ({ admin }),
      }),
    } as unknown as ExecutionContext;
  }

  it("permite purpose admin_session", () => {
    expect(
      guard.canActivate(
        ctx({
          id: "1",
          email: "a@b.com",
          role: AdminRole.ADMIN,
          receiveQuoteAlerts: true,
          purpose: "admin_session",
          name: "Admin",
          totpEnabled: true,
          active: true,
        }),
      ),
    ).toBe(true);
  });

  it("bloqueia purpose admin_pre_2fa (2FA incompleto)", () => {
    expect(() =>
      guard.canActivate(
        ctx({
          id: "1",
          email: "a@b.com",
          role: AdminRole.ADMIN,
          receiveQuoteAlerts: true,
          purpose: "admin_pre_2fa",
          name: "Admin",
          totpEnabled: false,
          active: true,
        }),
      ),
    ).toThrow(UnauthorizedException);
  });
});
