import { BadRequestException, NotFoundException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { QuoteOrderStatus } from "@prisma/client";
import { describe, expect, it, vi } from "vitest";
import { QuotesService } from "./quotes.service";

function buildService() {
  const whatsapp = {
    notifyNewQuote: vi.fn(),
    notifyQuoteApproved: vi.fn().mockResolvedValue({
      notificationId: "n1",
      deliveryStatus: "sent",
    }),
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
    quoteOrder: {
      findMany: vi.fn(),
      findUnique: vi.fn(),
      update: vi.fn(),
    },
    customer: {},
    artProject: {},
  };

  const config = {
    get: () => "http://localhost:3000",
  } as unknown as ConfigService;

  const quota = {
    resolveRawAnonymousToken: vi.fn(),
    hashSessionToken: vi.fn(),
  };

  const service = new QuotesService(
    prisma as never,
    quota as never,
    config,
    whatsapp as never,
  );

  return { service, prisma, whatsapp };
}

describe("QuotesService admin ops (T13)", () => {
  it("atualiza filamento/tempo e recalcula preço", async () => {
    const { service, prisma } = buildService();
    prisma.quoteOrder.findUnique.mockResolvedValue({
      id: "q1",
      status: QuoteOrderStatus.pending_review,
      estimatedFilamentG: 80,
      estimatedPrintHours: 4,
      finalPrice: null,
    });
    prisma.quoteOrder.update.mockResolvedValue({
      id: "q1",
      status: QuoteOrderStatus.pending_review,
      itemType: "custom_art",
      sizeCm: 15,
      estimatedFilamentG: 100,
      estimatedPrintHours: 5,
      calculatedPrice: 120,
      finalPrice: 120,
      paymentToken: null,
      createdAt: new Date("2026-01-01T00:00:00Z"),
      updatedAt: new Date("2026-01-01T00:00:00Z"),
      customer: { name: "Ana", whatsapp: "11999999999", email: "a@b.com" },
      artProject: { style: "toy_box" },
      catalogItem: null,
    });

    const result = await service.updateEstimate("q1", {
      estimatedFilamentG: 100,
      estimatedPrintHours: 5,
    });

    expect(result.estimatedFilamentG).toBe(100);
    expect(result.estimatedPrintHours).toBe(5);
    expect(prisma.quoteOrder.update).toHaveBeenCalled();
  });

  it("bloqueia edição de estimativa fora de pending_review", async () => {
    const { service, prisma } = buildService();
    prisma.quoteOrder.findUnique.mockResolvedValue({
      id: "q1",
      status: QuoteOrderStatus.paid,
    });

    await expect(
      service.updateEstimate("q1", { estimatedFilamentG: 10 }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it("atualiza status da fila de impressão", async () => {
    const { service, prisma } = buildService();
    prisma.quoteOrder.findUnique.mockResolvedValue({
      id: "q1",
      status: QuoteOrderStatus.paid,
    });
    prisma.quoteOrder.update.mockResolvedValue({
      id: "q1",
      status: QuoteOrderStatus.printing,
      itemType: "custom_art",
      sizeCm: 15,
      estimatedFilamentG: 80,
      estimatedPrintHours: 4,
      calculatedPrice: 100,
      finalPrice: 110,
      paymentToken: "tok",
      createdAt: new Date("2026-01-01T00:00:00Z"),
      updatedAt: new Date("2026-01-01T00:00:00Z"),
      customer: { name: "Ana", whatsapp: "11999999999", email: "a@b.com" },
      artProject: { style: "toy_box" },
      catalogItem: null,
    });

    const result = await service.updatePrintStatus("q1", "printing");
    expect(result.status).toBe("printing");
  });

  it("retorna 404 para pedido inexistente na fila", async () => {
    const { service, prisma } = buildService();
    prisma.quoteOrder.findUnique.mockResolvedValue(null);
    await expect(
      service.updatePrintStatus("missing", "shipped"),
    ).rejects.toBeInstanceOf(NotFoundException);
  });
});
