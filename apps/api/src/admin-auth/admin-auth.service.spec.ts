import { UnauthorizedException, ForbiddenException } from "@nestjs/common";
import type { ExecutionContext } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { JwtService } from "@nestjs/jwt";
import { Reflector } from "@nestjs/core";
import { AdminRole } from "@prisma/client";
import * as bcrypt from "bcryptjs";
import { generate, generateSecret } from "otplib";
import { describe, expect, it, vi } from "vitest";
import { AdminAuthService } from "./admin-auth.service";
import type { AdminRequestUser } from "./admin-auth.types";
import { deriveEncryptionKey, encryptSecret } from "./crypto.util";
import { AdminRolesGuard } from "./guards/admin-roles.guard";

function mockPrisma(user: Record<string, unknown> | null) {
  return {
    adminUser: {
      findUnique: vi.fn().mockResolvedValue(user),
      findMany: vi.fn().mockResolvedValue(user ? [user] : []),
      create: vi.fn(),
      update: vi.fn(),
    },
  };
}

describe("AdminAuthService", () => {
  const jwtSecret = "test-admin-jwt-secret";
  const encryptionKey = deriveEncryptionKey(jwtSecret);

  async function buildService(user: Record<string, unknown> | null) {
    const prisma = mockPrisma(user);
    const jwt = new JwtService({ secret: jwtSecret });
    const config = {
      get: (key: string) =>
        key === "ADMIN_TOTP_ISSUER" ? "Test Issuer" : undefined,
      getOrThrow: (key: string) => {
        if (key === "ADMIN_JWT_SECRET") return jwtSecret;
        throw new Error(`missing ${key}`);
      },
    } as unknown as ConfigService;

    const service = new AdminAuthService(
      prisma as never,
      jwt,
      config,
    );
    return { service, prisma, jwt };
  }

  it("login retorna SETUP_2FA_REQUIRED quando totp desabilitado", async () => {
    const passwordHash = await bcrypt.hash("ChangeMeAdmin123!", 4);
    const user = {
      id: "admin-1",
      name: "Admin",
      email: "admin@impressaosua.com.br",
      passwordHash,
      whatsapp: null,
      role: AdminRole.ADMIN,
      receiveQuoteAlerts: true,
      totpSecretEnc: null,
      totpEnabled: false,
      active: true,
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    const { service } = await buildService(user);
    const result = await service.login(user.email, "ChangeMeAdmin123!");

    expect(result.status).toBe("SETUP_2FA_REQUIRED");
    expect(result.preAuthToken).toBeTruthy();
  });

  it("rejeita senha inválida", async () => {
    const passwordHash = await bcrypt.hash("ChangeMeAdmin123!", 4);
    const user = {
      id: "admin-1",
      name: "Admin",
      email: "admin@impressaosua.com.br",
      passwordHash,
      whatsapp: null,
      role: AdminRole.ADMIN,
      receiveQuoteAlerts: true,
      totpSecretEnc: null,
      totpEnabled: false,
      active: true,
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    const { service } = await buildService(user);
    await expect(service.login(user.email, "wrong-password")).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });

  it("verifyTotp emite session token com purpose admin_session", async () => {
    const secret = generateSecret();
    const passwordHash = await bcrypt.hash("ChangeMeAdmin123!", 4);
    const user = {
      id: "admin-1",
      name: "Admin",
      email: "admin@impressaosua.com.br",
      passwordHash,
      whatsapp: null,
      role: AdminRole.ADMIN,
      receiveQuoteAlerts: true,
      totpSecretEnc: encryptSecret(secret, encryptionKey),
      totpEnabled: true,
      active: true,
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    const { service, jwt } = await buildService(user);
    const code = await generate({ secret });
    const preAdmin: AdminRequestUser = {
      id: user.id,
      email: user.email,
      role: user.role,
      receiveQuoteAlerts: true,
      purpose: "admin_pre_2fa",
      name: user.name,
      totpEnabled: true,
      active: true,
    };

    const result = await service.verifyTotp(preAdmin, code);
    const payload = await jwt.verifyAsync(result.accessToken, {
      secret: jwtSecret,
    });

    expect(payload.purpose).toBe("admin_session");
    expect(payload.sub).toBe(user.id);
  });

  it("bloqueia verifyTotp com token de sessão (não pre-2fa)", async () => {
    const { service } = await buildService(null);
    const sessionAdmin: AdminRequestUser = {
      id: "x",
      email: "a@b.com",
      role: AdminRole.ADMIN,
      receiveQuoteAlerts: true,
      purpose: "admin_session",
      name: "A",
      totpEnabled: true,
      active: true,
    };

    await expect(service.verifyTotp(sessionAdmin, "123456")).rejects.toThrow(
      /pré-2FA/i,
    );
  });
});

describe("AdminRolesGuard", () => {
  function createContext(admin: AdminRequestUser | undefined): ExecutionContext {
    return {
      switchToHttp: () => ({
        getRequest: () => ({ admin }),
      }),
      getHandler: () => ({}),
      getClass: () => ({}),
    } as unknown as ExecutionContext;
  }

  it("permite ADMIN em rota @Roles(ADMIN)", () => {
    const reflector = {
      getAllAndOverride: (key: string) => {
        if (key === "admin_roles") return [AdminRole.ADMIN];
        return undefined;
      },
    } as unknown as Reflector;
    const guard = new AdminRolesGuard(reflector);

    expect(
      guard.canActivate(
        createContext({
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

  it("bloqueia COMMERCIAL em rota @Roles(ADMIN)", () => {
    const reflector = {
      getAllAndOverride: (key: string) => {
        if (key === "admin_roles") return [AdminRole.ADMIN];
        return undefined;
      },
    } as unknown as Reflector;
    const guard = new AdminRolesGuard(reflector);

    expect(() =>
      guard.canActivate(
        createContext({
          id: "2",
          email: "c@b.com",
          role: AdminRole.COMMERCIAL,
          receiveQuoteAlerts: true,
          purpose: "admin_session",
          name: "Comercial",
          totpEnabled: true,
          active: true,
        }),
      ),
    ).toThrow(ForbiddenException);
  });

  it("bloqueia quando receive_quote_alerts é exigido e está false", () => {
    const reflector = {
      getAllAndOverride: (key: string) => {
        if (key === "require_quote_alerts") return true;
        return undefined;
      },
    } as unknown as Reflector;
    const guard = new AdminRolesGuard(reflector);

    expect(() =>
      guard.canActivate(
        createContext({
          id: "3",
          email: "c@b.com",
          role: AdminRole.COMMERCIAL,
          receiveQuoteAlerts: false,
          purpose: "admin_session",
          name: "Comercial",
          totpEnabled: true,
          active: true,
        }),
      ),
    ).toThrow(/receive_quote_alerts/);
  });
});
