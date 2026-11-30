import { BadRequestException, NotFoundException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { DeliveryStatus, QuoteOrderStatus } from "@prisma/client";
import { describe, expect, it, vi } from "vitest";
import { QuotesService } from "./quotes.service";

function buildService() {
  const whatsapp = {
    notifyNewQuote: vi.fn().mockResolvedValue({
      recipientCount: 1,
      results: [],
    }),
    notifyQuoteApproved: vi.fn().mockResolvedValue({
      notificationId: "n-wa-1",
      deliveryStatus: DeliveryStatus.sent,
      messageId: "mock-1",
      message: "ok",
    }),
  };

  const quota = {
    resolveRawAnonymousToken: vi.fn().mockReturnValue("raw-token"),
    hashSessionToken: vi.fn().mockReturnValue("hash"),
  };

  const prisma = {
    pricingSettings: {
      findUnique: vi.fn().mockResolvedValue({
        filamentCostPerGram: 0.12,
        printerHourCost: 8,
        energyAndWearFactor: 1.15,
        profitMarginPct: 40,
      }),
    },
    customer: {
      findUnique: vi.fn().mockResolvedValue(null),
      findFirst: vi.fn().mockResolvedValue(null),
      create: vi.fn().mockResolvedValue({
        id: "cust-1",
        name: "Maria",
        whatsapp: "11988887777",
      }),
      update: vi.fn(),
    },
    artProject: {
      create: vi.fn().mockResolvedValue({ id: "art-1" }),
      findUnique: vi.fn(),
      update: vi.fn(),
    },
    catalogItem: {
      findFirst: vi.fn(),
    },
    anonymousSession: {
      findUnique: vi.fn(),
    },
    quoteOrder: {
      create: vi.fn().mockResolvedValue({
        id: "quote-1",
        status: QuoteOrderStatus.pending_review,
        calculatedPrice: 100,
        sizeCm: 12,
      }),
      findUnique: vi.fn(),
      update: vi.fn(),
    },
  };

  const config = {
    get: (key: string) =>
      key === "WEB_ORIGIN" ? "http://localhost:3000" : undefined,
  } as unknown as ConfigService;

  const service = new QuotesService(
    prisma as never,
    quota as never,
    config,
    whatsapp as never,
  );

  return { service, prisma, whatsapp, quota };
}

describe("QuotesService", () => {
  it("cria orçamento e dispara alerta WhatsApp/backoffice", async () => {
    const { service, prisma, whatsapp } = buildService();

    const result = await service.create({
      customerName: "Maria",
      whatsapp: "11988887777",
      style: "toy_box",
      optionalPrompt: "boné",
    });

    expect(prisma.quoteOrder.create).toHaveBeenCalled();
    expect(whatsapp.notifyNewQuote).toHaveBeenCalledWith(
      expect.objectContaining({
        quoteOrderId: "quote-1",
        customerName: "Maria",
        style: "toy_box",
      }),
    );
    expect(result.id).toBe("quote-1");
    expect(result.alerts.recipientCount).toBe(1);
    expect(result).not.toHaveProperty("estimatedFilamentG");
    expect(result).not.toHaveProperty("estimatedPrintHours");
  });

  it("resposta pública do checkout não inclui filamento nem horas", async () => {
    const { service, prisma, whatsapp } = buildService();

    prisma.artProject.findUnique.mockResolvedValue({
      id: "proj-1",
      status: "checkout",
      style: "toy_box",
      customerId: null,
      anonymousSessionId: "anon-1",
      approvedModelId: "model-1",
      optionalPrompt: null,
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
    expect(whatsapp.notifyNewQuote).toHaveBeenCalled();

    const createData = prisma.quoteOrder.create.mock.calls[0]?.[0]?.data;
    expect(createData.estimatedFilamentG).toBeGreaterThan(0);
    expect(createData.estimatedPrintHours).toBeGreaterThan(0);
    expect(createData.shippingAddress).toContain("Rua das Flores");
  });

  it("aprova orçamento, gera link de pagamento e notifica o cliente", async () => {
    const { service, prisma, whatsapp } = buildService();

    prisma.quoteOrder.findUnique.mockResolvedValue({
      id: "quote-1",
      status: QuoteOrderStatus.pending_review,
      customer: {
        id: "cust-1",
        name: "Maria",
        whatsapp: "11988887777",
      },
      artProject: { optionalPrompt: null },
    });
    prisma.quoteOrder.update.mockResolvedValue({
      id: "quote-1",
      status: QuoteOrderStatus.approved_awaiting_payment,
      finalPrice: 199.9,
      paymentToken: "token-abc",
    });

    const result = await service.approve("quote-1", "admin-1", {
      finalPrice: 199.9,
    });

    expect(prisma.quoteOrder.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          status: QuoteOrderStatus.approved_awaiting_payment,
          finalPrice: 199.9,
        }),
      }),
    );
    expect(whatsapp.notifyQuoteApproved).toHaveBeenCalledWith(
      expect.objectContaining({
        quoteOrderId: "quote-1",
        finalPrice: 199.9,
        paymentUrl: expect.stringContaining("/pagar/"),
      }),
    );
    expect(result.paymentUrl).toContain("/pagar/");
    expect(result.status).toBe(QuoteOrderStatus.approved_awaiting_payment);
  });

  it("recusa aprovação se orçamento não está pendente", async () => {
    const { service, prisma } = buildService();
    prisma.quoteOrder.findUnique.mockResolvedValue({
      id: "quote-1",
      status: QuoteOrderStatus.paid,
      customer: { name: "Maria", whatsapp: "11988887777" },
      artProject: null,
    });

    await expect(
      service.approve("quote-1", "admin-1", { finalPrice: 10 }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it("recusa aprovação se orçamento não existe", async () => {
    const { service, prisma } = buildService();
    prisma.quoteOrder.findUnique.mockResolvedValue(null);

    await expect(
      service.approve("missing", "admin-1", { finalPrice: 10 }),
    ).rejects.toBeInstanceOf(NotFoundException);
  });
});
