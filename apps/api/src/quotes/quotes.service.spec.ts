import { BadRequestException, NotFoundException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import {
  DeliveryStatus,
  QuoteOrderStatus,
} from "@prisma/client";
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
      create: vi.fn().mockResolvedValue({
        id: "cust-1",
        name: "Maria",
        whatsapp: "11988887777",
      }),
      update: vi.fn(),
    },
    artProject: {
      create: vi.fn().mockResolvedValue({ id: "art-1" }),
    },
    quoteOrder: {
      create: vi.fn().mockResolvedValue({
        id: "quote-1",
        status: QuoteOrderStatus.pending_review,
        calculatedPrice: 100,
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
    config,
    whatsapp as never,
  );

  return { service, prisma, whatsapp };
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
        where: { id: "quote-1" },
        data: expect.objectContaining({
          finalPrice: 199.9,
          status: QuoteOrderStatus.approved_awaiting_payment,
          approvedByAdmin: { connect: { id: "admin-1" } },
        }),
      }),
    );

    expect(whatsapp.notifyQuoteApproved).toHaveBeenCalledWith(
      expect.objectContaining({
        quoteOrderId: "quote-1",
        customerName: "Maria",
        finalPrice: 199.9,
        approvedByAdminId: "admin-1",
        paymentUrl: expect.stringMatching(
          /^http:\/\/localhost:3000\/pagar\//,
        ),
      }),
    );

    expect(result.whatsappDelivery.deliveryStatus).toBe(DeliveryStatus.sent);
    expect(result.paymentUrl).toMatch(/\/pagar\//);
  });

  it("rejeita aprovação de orçamento inexistente", async () => {
    const { service, prisma } = buildService();
    prisma.quoteOrder.findUnique.mockResolvedValue(null);

    await expect(
      service.approve("missing", "admin-1", { finalPrice: 10 }),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it("rejeita aprovação quando status não é pending_review", async () => {
    const { service, prisma } = buildService();
    prisma.quoteOrder.findUnique.mockResolvedValue({
      id: "quote-1",
      status: QuoteOrderStatus.paid,
      customer: { name: "X", whatsapp: "11999999999" },
      artProject: null,
    });

    await expect(
      service.approve("quote-1", "admin-1", { finalPrice: 10 }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });
});
