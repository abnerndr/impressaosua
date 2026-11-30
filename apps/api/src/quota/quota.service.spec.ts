import { ForbiddenException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import {
  ANONYMOUS_FREE_GENERATIONS,
  LOGGED_LIMIT_WARNING_AT,
} from "@impressaosua/shared";
import { AnonSessionCookieService } from "./anon-session-cookie.service";
import { QuotaService } from "./quota.service";

type PrismaMock = {
  customer: {
    findUnique: jest.Mock;
    update: jest.Mock;
  };
  anonymousSession: {
    findUnique: jest.Mock;
    create: jest.Mock;
    update: jest.Mock;
  };
  artProject: {
    count: jest.Mock;
  };
  pricingSettings: {
    findUnique: jest.Mock;
  };
};

function createPrismaMock(): PrismaMock {
  return {
    customer: {
      findUnique: jest.fn(),
      update: jest.fn(),
    },
    anonymousSession: {
      findUnique: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
    },
    artProject: {
      count: jest.fn(),
    },
    pricingSettings: {
      findUnique: jest.fn(),
    },
  };
}

function createConfig(): ConfigService {
  return {
    get: (key: string) => {
      if (key === "CUSTOMER_JWT_SECRET") return "test-secret-at-least-16";
      if (key === "ANON_SESSION_SECRET") return "anon-secret-at-least-16";
      if (key === "ANON_IP_HASH_SALT") return "ip-salt-test";
      if (key === "NODE_ENV") return "test";
      return undefined;
    },
  } as unknown as ConfigService;
}

describe("QuotaService", () => {
  let prisma: PrismaMock;
  let service: QuotaService;
  let anonCookie: AnonSessionCookieService;

  beforeEach(() => {
    prisma = createPrismaMock();
    const config = createConfig();
    anonCookie = new AnonSessionCookieService(config);
    service = new QuotaService(
      prisma as unknown as ConstructorParameters<typeof QuotaService>[0],
      config,
      anonCookie,
    );
    prisma.pricingSettings.findUnique.mockResolvedValue({
      id: "default",
      freeLoggedGenerationsLimit: 5,
    });
  });

  describe("visitante anônimo (cookie assinado + IP hash)", () => {
    it("1ª arte — permite e cria sessão com generations_count=1", async () => {
      prisma.anonymousSession.findUnique.mockResolvedValue(null);
      prisma.anonymousSession.create.mockResolvedValue({
        id: "sess-1",
        generationsCount: 0,
        ipHash: null,
      });
      prisma.anonymousSession.update.mockResolvedValue({
        id: "sess-1",
        generationsCount: 1,
      });

      const decision = await service.consumeGeneration({
        clientIp: "203.0.113.10",
      });

      expect(decision.allowed).toBe(true);
      expect(decision.code).toBe("OK");
      expect(decision.generationsUsed).toBe(1);
      expect(decision.generationsLimit).toBe(ANONYMOUS_FREE_GENERATIONS);
      expect(decision.anonymousSessionToken).toBeDefined();
      expect(prisma.anonymousSession.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            generationsCount: 0,
            ipHash: expect.any(String),
          }),
        }),
      );
      expect(prisma.anonymousSession.update).toHaveBeenCalledWith({
        where: { id: "sess-1" },
        data: { generationsCount: { increment: 1 } },
      });
    });

    it("2ª arte — permite e sobe contagem para 2", async () => {
      const { rawToken } = anonCookie.createSignedToken();
      const tokenHash = service.hashSessionToken(rawToken);

      prisma.anonymousSession.findUnique.mockResolvedValue({
        id: "sess-1",
        sessionTokenHash: tokenHash,
        generationsCount: 1,
        ipHash: service.hashIp("203.0.113.10"),
      });
      prisma.anonymousSession.update.mockResolvedValue({
        id: "sess-1",
        generationsCount: 2,
      });

      const decision = await service.consumeGeneration({
        anonymousSessionToken: anonCookie.sign(rawToken),
        clientIp: "203.0.113.10",
      });

      expect(decision.allowed).toBe(true);
      expect(decision.code).toBe("OK");
      expect(decision.generationsUsed).toBe(2);
    });

    it("3ª arte — bloqueia com LOGIN_REQUIRED (sem incrementar)", async () => {
      const { rawToken } = anonCookie.createSignedToken();
      const tokenHash = service.hashSessionToken(rawToken);

      prisma.anonymousSession.findUnique.mockResolvedValue({
        id: "sess-1",
        sessionTokenHash: tokenHash,
        generationsCount: 2,
        ipHash: service.hashIp("203.0.113.10"),
      });

      const decision = await service.consumeGeneration({
        anonymousSessionToken: rawToken,
        clientIp: "203.0.113.10",
      });

      expect(decision.allowed).toBe(false);
      expect(decision.code).toBe("LOGIN_REQUIRED");
      expect(decision.generationsUsed).toBe(2);
      expect(prisma.anonymousSession.update).not.toHaveBeenCalledWith(
        expect.objectContaining({
          data: { generationsCount: { increment: 1 } },
        }),
      );
    });

    it("authorizeGenerationOrThrow — propaga LOGIN_REQUIRED", async () => {
      const { rawToken } = anonCookie.createSignedToken();
      prisma.anonymousSession.findUnique.mockResolvedValue({
        id: "sess-1",
        generationsCount: 2,
        ipHash: null,
      });

      await expect(
        service.authorizeGenerationOrThrow({
          anonymousSessionToken: rawToken,
        }),
      ).rejects.toBeInstanceOf(ForbiddenException);

      try {
        await service.authorizeGenerationOrThrow({
          anonymousSessionToken: rawToken,
        });
      } catch (err) {
        const response = (err as ForbiddenException).getResponse() as {
          code: string;
        };
        expect(response.code).toBe("LOGIN_REQUIRED");
      }
    });
  });

  describe("usuário logado sem compra", () => {
    const customerId = "cust-1";

    beforeEach(() => {
      prisma.customer.findUnique.mockResolvedValue({
        id: customerId,
        hasPurchased: false,
      });
    });

    it("aviso LIMIT_WARNING na 5ª arte (used=4 → próxima é a 5ª)", async () => {
      prisma.artProject.count.mockResolvedValue(4);

      const decision = await service.consumeGeneration({ customerId });

      expect(decision.allowed).toBe(true);
      expect(decision.code).toBe("LIMIT_WARNING");
      expect(decision.generationsUsed).toBe(LOGGED_LIMIT_WARNING_AT);
      expect(decision.generationsLimit).toBe(5);
      expect(decision.message.toLowerCase()).toContain("limite");
    });

    it("respeita teto de pricing_settings.free_logged_generations_limit", async () => {
      prisma.pricingSettings.findUnique.mockResolvedValue({
        id: "default",
        freeLoggedGenerationsLimit: 5,
      });
      prisma.artProject.count.mockResolvedValue(5);

      const decision = await service.consumeGeneration({ customerId });

      expect(decision.allowed).toBe(false);
      expect(decision.code).toBe("LIMIT_REACHED");
      expect(decision.generationsLimit).toBe(5);
    });

    it("com teto maior que 5, libera 6ª mas mantém LIMIT_WARNING após a 5ª", async () => {
      prisma.pricingSettings.findUnique.mockResolvedValue({
        id: "default",
        freeLoggedGenerationsLimit: 8,
      });
      prisma.artProject.count.mockResolvedValue(5);

      const decision = await service.consumeGeneration({ customerId });

      expect(decision.allowed).toBe(true);
      expect(decision.code).toBe("LIMIT_WARNING");
      expect(decision.generationsUsed).toBe(6);
      expect(decision.generationsLimit).toBe(8);
    });
  });

  describe("renovação após primeira compra paga", () => {
    it("renewAfterPurchase marca has_purchased e libera gerações", async () => {
      const customerId = "cust-paid";
      prisma.customer.update.mockResolvedValue({
        id: customerId,
        hasPurchased: true,
      });

      await service.renewAfterPurchase(customerId);

      expect(prisma.customer.update).toHaveBeenCalledWith({
        where: { id: customerId },
        data: { hasPurchased: true },
      });

      prisma.customer.findUnique.mockResolvedValue({
        id: customerId,
        hasPurchased: true,
      });
      prisma.artProject.count.mockResolvedValue(20);

      const decision = await service.consumeGeneration({ customerId });

      expect(decision.allowed).toBe(true);
      expect(decision.code).toBe("OK");
      expect(decision.generationsLimit).toBeNull();
      expect(decision.message.toLowerCase()).toContain("compra");
    });
  });

  describe("AnonSessionCookieService", () => {
    it("assina e verifica cookie HTTP-only", () => {
      const { rawToken, signedCookie } = anonCookie.createSignedToken();
      expect(anonCookie.parseSignedCookie(signedCookie)).toBe(rawToken);
      expect(anonCookie.parseSignedCookie("tampered." + "00".repeat(32))).toBe(
        null,
      );
      expect(anonCookie.cookieOptions().httpOnly).toBe(true);
    });
  });
});
