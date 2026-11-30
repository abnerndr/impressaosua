import { UnauthorizedException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { AuthService } from "./auth.service";
import { CustomerJwtService } from "./customer-jwt.service";
import type { OAuthProvider } from "./providers/oauth-provider.interface";
import { MockOAuthProvider } from "./providers/mock-oauth.provider";

type PrismaMock = {
  customer: {
    findUnique: jest.Mock;
    create: jest.Mock;
    update: jest.Mock;
  };
  anonymousSession: {
    findUnique: jest.Mock;
    update: jest.Mock;
  };
  artProject: {
    updateMany: jest.Mock;
    findMany: jest.Mock;
  };
};

function createPrismaMock(): PrismaMock {
  return {
    customer: {
      findUnique: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
    },
    anonymousSession: {
      findUnique: jest.fn(),
      update: jest.fn(),
    },
    artProject: {
      updateMany: jest.fn(),
      findMany: jest.fn(),
    },
  };
}

describe("AuthService", () => {
  let prisma: PrismaMock;
  let service: AuthService;
  let providers: OAuthProvider[];

  beforeEach(() => {
    prisma = createPrismaMock();
    providers = [
      new MockOAuthProvider("google"),
      new MockOAuthProvider("apple"),
    ];
    const config = {
      get: (key: string) => {
        if (key === "AUTH_OAUTH_MODE") return "mock";
        if (key === "WEB_ORIGIN") return "http://localhost:3000";
        return undefined;
      },
    } as unknown as ConfigService;

    service = new AuthService(
      prisma as unknown as ConstructorParameters<typeof AuthService>[0],
      config,
      providers,
    );
  });

  describe("mock OAuth adapters", () => {
    it("verifica token Google mock e normaliza e-mail", async () => {
      const profile = await service
        .getProvider("google")
        .verifyIdToken("mock-google:uid-42:User@Example.com:Ada");
      expect(profile).toEqual({
        provider: "google",
        providerUserId: "uid-42",
        email: "user@example.com",
        name: "Ada",
        emailVerified: true,
      });
    });

    it("rejeita token mock de provedor errado", async () => {
      await expect(
        service
          .getProvider("apple")
          .verifyIdToken("mock-google:uid:a@b.com"),
      ).rejects.toBeInstanceOf(UnauthorizedException);
    });
  });

  describe("loginWithProfile", () => {
    it("cria customer novo", async () => {
      prisma.customer.findUnique
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce(null);
      prisma.customer.create.mockResolvedValue({
        id: "c1",
        email: "a@b.com",
        name: "Ada",
        authProvider: "google",
        providerUserId: "uid",
        hasPurchased: false,
      });

      const customer = await service.loginWithProfile({
        provider: "google",
        providerUserId: "uid",
        email: "a@b.com",
        name: "Ada",
        emailVerified: true,
      });

      expect(customer.id).toBe("c1");
      expect(prisma.customer.create).toHaveBeenCalled();
    });

    it("atualiza customer existente pelo provedor", async () => {
      prisma.customer.findUnique.mockResolvedValueOnce({
        id: "c1",
        email: "old@b.com",
        name: "Old",
        authProvider: "google",
        providerUserId: "uid",
        hasPurchased: false,
      });
      prisma.customer.update.mockResolvedValue({
        id: "c1",
        email: "new@b.com",
        name: "New",
        authProvider: "google",
        providerUserId: "uid",
        hasPurchased: false,
      });

      const customer = await service.loginWithProfile({
        provider: "google",
        providerUserId: "uid",
        email: "new@b.com",
        name: "New",
        emailVerified: true,
      });

      expect(customer.email).toBe("new@b.com");
      expect(prisma.customer.update).toHaveBeenCalled();
    });
  });

  describe("syncLocalHistory", () => {
    it("vincula artProjectIds ao customer", async () => {
      prisma.artProject.updateMany.mockResolvedValue({ count: 2 });
      prisma.artProject.findMany.mockResolvedValue([
        { id: "p1" },
        { id: "p2" },
      ]);

      const result = await service.syncLocalHistory("cust-1", {
        artProjectIds: ["p1", "p2"],
      });

      expect(result.linkedProjects).toBe(2);
      expect(result.projectIds).toEqual(["p1", "p2"]);
      expect(result.migratedSession).toBe(false);
      expect(prisma.artProject.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({
          data: { customerId: "cust-1" },
        }),
      );
    });

    it("migra sessão anônima e suas artes", async () => {
      prisma.anonymousSession.findUnique.mockResolvedValue({
        id: "sess-1",
        artProjects: [{ id: "p9" }],
      });
      prisma.anonymousSession.update.mockResolvedValue({});
      prisma.artProject.updateMany.mockResolvedValue({ count: 1 });
      prisma.artProject.findMany.mockResolvedValue([{ id: "p9" }]);

      const result = await service.syncLocalHistory("cust-1", {
        anonymousSessionToken: "anon-token-abcdef",
      });

      expect(result.migratedSession).toBe(true);
      expect(result.projectIds).toEqual(["p9"]);
      expect(prisma.anonymousSession.update).toHaveBeenCalledWith({
        where: { id: "sess-1" },
        data: { migratedCustomerId: "cust-1" },
      });
    });
  });
});

describe("CustomerJwtService cookie + token", () => {
  it("assina e verifica JWT de cliente", () => {
    const config = {
      get: (key: string) => {
        if (key === "CUSTOMER_JWT_SECRET") return "test-secret-at-least-16";
        if (key === "CUSTOMER_JWT_EXPIRES_IN") return "1h";
        if (key === "NODE_ENV") return "test";
        return undefined;
      },
    } as unknown as ConfigService;

    const jwt = new CustomerJwtService(config);
    const token = jwt.signCustomer({ id: "c1", email: "a@b.com" });
    const payload = jwt.verifyCustomer(token);
    expect(payload).toEqual({
      sub: "c1",
      email: "a@b.com",
      typ: "customer",
    });
    expect(jwt.cookieOptions().httpOnly).toBe(true);
  });
});
