import { QuotesService } from "./quotes.service";

function createPrismaMock() {
  return {
    artProject: {
      findUnique: jest.fn(),
      update: jest.fn(),
    },
    catalogItem: {
      findFirst: jest.fn(),
    },
    quoteOrder: {
      create: jest.fn(),
    },
    customer: {
      findFirst: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
    },
    pricingSettings: {
      findUnique: jest.fn().mockResolvedValue({
        filamentCostPerGram: 0.35,
        printerHourCost: 12,
        energyAndWearFactor: 1.15,
        profitMarginPct: 35,
      }),
    },
    anonymousSession: {
      findUnique: jest.fn(),
    },
  };
}

describe("QuotesService (T10)", () => {
  it("resposta pública do checkout não inclui filamento nem horas", async () => {
    const prisma = createPrismaMock();
    const quota = {
      resolveRawAnonymousToken: jest.fn().mockReturnValue("raw-token"),
      hashSessionToken: jest.fn().mockReturnValue("hash"),
    };

    prisma.artProject.findUnique.mockResolvedValue({
      id: "proj-1",
      status: "checkout",
      style: "toy_box",
      customerId: null,
      anonymousSessionId: "anon-1",
      approvedModelId: "model-1",
      models: [
        {
          id: "model-1",
          estimatedFilamentG: 80,
          estimatedPrintHours: 6,
        },
      ],
    });
    prisma.anonymousSession.findUnique.mockResolvedValue({ id: "anon-1" });
    prisma.customer.findFirst.mockResolvedValue(null);
    prisma.customer.create.mockResolvedValue({ id: "cust-guest" });
    prisma.customer.update.mockResolvedValue({});
    prisma.artProject.update.mockResolvedValue({});
    prisma.quoteOrder.create.mockResolvedValue({
      id: "quote-1",
      status: "pending_review",
      sizeCm: 12,
    });

    const service = new QuotesService(
      prisma as never,
      quota as never,
    );

    const response = await service.createCheckout({
      body: {
        customerName: "Ana Silva",
        whatsapp: "+5511999998888",
        address: "Rua das Flores, 120 — São Paulo",
        sizeCm: 12,
        artProjectId: "proj-1",
      },
      anonymousSessionToken: "raw-token",
    });

    expect(response.quoteId).toBe("quote-1");
    expect(response).not.toHaveProperty("estimatedFilamentG");
    expect(response).not.toHaveProperty("estimatedPrintHours");
    expect(response).not.toHaveProperty("filamentG");
    expect(response).not.toHaveProperty("printHours");
    expect(typeof response.estimatedPrice).toBe("number");

    const createData = prisma.quoteOrder.create.mock.calls[0]?.[0]?.data;
    expect(createData.estimatedFilamentG).toBeGreaterThan(0);
    expect(createData.estimatedPrintHours).toBeGreaterThan(0);
    expect(createData.shippingAddress).toContain("Rua das Flores");
  });
});
