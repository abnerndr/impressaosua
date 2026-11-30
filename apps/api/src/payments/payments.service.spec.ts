import {
  BadRequestException,
  NotFoundException,
  UnauthorizedException,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import {
  PaymentMethod,
  PaymentProvider,
  PaymentStatus,
  QuoteOrderStatus,
} from "@prisma/client";
import { createHmac } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import { AbacateMockClient } from "./abacate-mock.client";
import { AsaasMockClient } from "./asaas-mock.client";
import { PaymentsService } from "./payments.service";
import { ABACATEPAY_WEBHOOK_PUBLIC_KEY } from "./webhook-security";

function buildService(overrides?: {
  asaas?: AsaasMockClient;
  abacate?: AbacateMockClient;
  env?: Record<string, string>;
}) {
  const asaas = overrides?.asaas ?? new AsaasMockClient();
  const abacate = overrides?.abacate ?? new AbacateMockClient();
  const env: Record<string, string> = {
    ASAAS_WEBHOOK_TOKEN: "asaas-webhook-token-min-32-chars!!",
    ABACATEPAY_WEBHOOK_SECRET:
      "f72179170ec5a0c845c0fcd18457e241006d09363b2d2a7d296d7bffbcd027c4",
    WEB_ORIGIN: "http://localhost:3000",
    ...overrides?.env,
  };

  const config = {
    get: (key: string) => env[key],
  } as unknown as ConfigService;

  const prisma = {
    quoteOrder: {
      findUnique: vi.fn(),
      update: vi.fn(),
    },
    payment: {
      create: vi.fn(),
      update: vi.fn(),
      findUnique: vi.fn(),
      findFirst: vi.fn(),
      updateMany: vi.fn(),
    },
    customer: {
      update: vi.fn(),
    },
    $transaction: vi.fn(async (fn: (tx: unknown) => Promise<unknown>) =>
      fn({
        payment: {
          update: prisma.payment.update,
          updateMany: prisma.payment.updateMany,
        },
        quoteOrder: { update: prisma.quoteOrder.update },
        customer: { update: prisma.customer.update },
      }),
    ),
  };

  const service = new PaymentsService(
    prisma as never,
    config,
    asaas,
    abacate,
  );

  return { service, prisma, asaas, abacate, env };
}

const approvedQuote = {
  id: "quote-1",
  paymentToken: "tok-abc",
  status: QuoteOrderStatus.approved_awaiting_payment,
  finalPrice: 199.9,
  calculatedPrice: 180,
  itemType: "custom_art",
  customerId: "cust-1",
  customer: {
    id: "cust-1",
    name: "Maria",
    email: "maria@example.com",
    whatsapp: "11988887777",
  },
  payments: [] as Array<{
    id: string;
    status: PaymentStatus;
    method: PaymentMethod;
    provider: PaymentProvider;
    paymentUrl: string | null;
    pixQrCode: string | null;
    externalId: string | null;
    createdAt: Date;
  }>,
};

describe("PaymentsService", () => {
  it("retorna página pública sem filamento/tempo", async () => {
    const { service, prisma } = buildService();
    prisma.quoteOrder.findUnique.mockResolvedValue({
      ...approvedQuote,
      estimatedFilamentG: 80,
      estimatedPrintHours: 4,
    });

    const page = await service.getByToken("tok-abc");

    expect(page.token).toBe("tok-abc");
    expect(page.finalPrice).toBe(199.9);
    expect(page.alreadyPaid).toBe(false);
    expect(page).not.toHaveProperty("estimatedFilamentG");
    expect(page).not.toHaveProperty("estimatedPrintHours");
    expect(JSON.stringify(page)).not.toMatch(/filament|printHours|print_hours/i);
  });

  it("gera cobrança cartão via Asaas (mock)", async () => {
    const { service, prisma, asaas } = buildService();
    prisma.quoteOrder.findUnique.mockResolvedValue(approvedQuote);
    prisma.payment.create.mockResolvedValue({
      id: "pay-1",
      quoteOrderId: "quote-1",
      provider: PaymentProvider.asaas,
      method: PaymentMethod.credit_card,
      status: PaymentStatus.pending,
      paymentUrl: null,
      pixQrCode: null,
      externalId: null,
    });
    prisma.payment.update.mockImplementation(({ data }: { data: object }) =>
      Promise.resolve({
        id: "pay-1",
        quoteOrderId: "quote-1",
        provider: PaymentProvider.asaas,
        method: PaymentMethod.credit_card,
        status: PaymentStatus.pending,
        paymentUrl: null,
        pixQrCode: null,
        externalId: null,
        ...data,
      }),
    );

    const result = await service.createCharge("tok-abc", "credit_card");

    expect(asaas.charges).toHaveLength(1);
    expect(result.provider).toBe(PaymentProvider.asaas);
    expect(result.method).toBe(PaymentMethod.credit_card);
    expect(result.paymentUrl).toMatch(/sandbox\.asaas\.com/);
    expect(result.externalId).toMatch(/^pay_mock_/);
  });

  it("gera cobrança Pix via AbacatePay (mock)", async () => {
    const { service, prisma, abacate } = buildService();
    prisma.quoteOrder.findUnique.mockResolvedValue(approvedQuote);
    prisma.payment.create.mockResolvedValue({
      id: "pay-pix-1",
      quoteOrderId: "quote-1",
      provider: PaymentProvider.abacatepay,
      method: PaymentMethod.pix,
      status: PaymentStatus.pending,
      paymentUrl: null,
      pixQrCode: null,
      externalId: null,
    });
    prisma.payment.update.mockImplementation(({ data }: { data: object }) =>
      Promise.resolve({
        id: "pay-pix-1",
        quoteOrderId: "quote-1",
        provider: PaymentProvider.abacatepay,
        method: PaymentMethod.pix,
        status: PaymentStatus.pending,
        paymentUrl: null,
        pixQrCode: null,
        externalId: null,
        ...data,
      }),
    );

    const result = await service.createCharge("tok-abc", "pix");

    expect(abacate.charges).toHaveLength(1);
    expect(result.provider).toBe(PaymentProvider.abacatepay);
    expect(result.method).toBe(PaymentMethod.pix);
    expect(result.pixQrCode).toBeTruthy();
    expect(result.externalId).toMatch(/^pix_char_mock_/);
  });

  it("webhook Asaas válido marca paid e has_purchased", async () => {
    const { service, prisma, env } = buildService();

    prisma.payment.findUnique.mockResolvedValue({
      id: "pay-1",
      quoteOrderId: "quote-1",
      status: PaymentStatus.pending,
      quoteOrder: { customerId: "cust-1" },
    });
    prisma.payment.update.mockResolvedValue({});
    prisma.quoteOrder.update.mockResolvedValue({});
    prisma.customer.update.mockResolvedValue({});
    prisma.payment.updateMany.mockResolvedValue({ count: 0 });

    const result = (await service.handleAsaasWebhook(
      env.ASAAS_WEBHOOK_TOKEN,
      {
        event: "PAYMENT_RECEIVED",
        payment: {
          id: "pay_asaas_1",
          externalReference: "pay-1",
        },
      },
    )) as {
      matched?: boolean;
      hasPurchased?: boolean;
    };

    expect(result.matched).toBe(true);
    expect(result.hasPurchased).toBe(true);
    expect(prisma.customer.update).toHaveBeenCalledWith({
      where: { id: "cust-1" },
      data: { hasPurchased: true },
    });
    expect(prisma.quoteOrder.update).toHaveBeenCalledWith({
      where: { id: "quote-1" },
      data: { status: QuoteOrderStatus.paid },
    });
  });

  it("webhook Asaas rejeita token inválido", async () => {
    const { service } = buildService();

    await expect(
      service.handleAsaasWebhook("token-errado", {
        event: "PAYMENT_RECEIVED",
        payment: { id: "x", externalReference: "pay-1" },
      }),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it("webhook AbacatePay válido marca paid e renova cota (has_purchased)", async () => {
    const { service, prisma, env } = buildService();

    prisma.payment.findUnique.mockResolvedValue({
      id: "pay-pix-1",
      quoteOrderId: "quote-1",
      status: PaymentStatus.pending,
      quoteOrder: { customerId: "cust-1" },
    });
    prisma.payment.update.mockResolvedValue({});
    prisma.quoteOrder.update.mockResolvedValue({});
    prisma.customer.update.mockResolvedValue({});
    prisma.payment.updateMany.mockResolvedValue({ count: 0 });

    const body = {
      id: "log_1",
      event: "transparent.completed",
      apiVersion: 2,
      data: {
        transparent: {
          id: "pix_char_1",
          status: "PAID",
          metadata: { paymentId: "pay-pix-1" },
        },
      },
    };
    const rawBody = Buffer.from(JSON.stringify(body), "utf8");
    const signature = createHmac("sha256", ABACATEPAY_WEBHOOK_PUBLIC_KEY)
      .update(rawBody)
      .digest("base64");

    const result = (await service.handleAbacateWebhook({
      secretHeader: env.ABACATEPAY_WEBHOOK_SECRET,
      signatureHeader: signature,
      rawBody,
      body,
    })) as {
      matched?: boolean;
      hasPurchased?: boolean;
    };

    expect(result.matched).toBe(true);
    expect(result.hasPurchased).toBe(true);
    expect(prisma.customer.update).toHaveBeenCalledWith({
      where: { id: "cust-1" },
      data: { hasPurchased: true },
    });
  });

  it("webhook AbacatePay rejeita secret inválido", async () => {
    const { service } = buildService();
    const body = { event: "transparent.completed", data: {} };
    const rawBody = Buffer.from(JSON.stringify(body), "utf8");

    await expect(
      service.handleAbacateWebhook({
        secretHeader: "secret-errado",
        signatureHeader: "x",
        rawBody,
        body,
      }),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it("rejeita charge com token inexistente", async () => {
    const { service, prisma } = buildService();
    prisma.quoteOrder.findUnique.mockResolvedValue(null);

    await expect(
      service.createCharge("missing", "pix"),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it("rejeita charge quando orçamento já está pago", async () => {
    const { service, prisma } = buildService();
    prisma.quoteOrder.findUnique.mockResolvedValue({
      ...approvedQuote,
      status: QuoteOrderStatus.paid,
    });

    await expect(
      service.createCharge("tok-abc", "pix"),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it("markPaid é idempotente", async () => {
    const { service, prisma } = buildService();
    prisma.payment.findUnique.mockResolvedValue({
      id: "pay-1",
      quoteOrderId: "quote-1",
      status: PaymentStatus.paid,
      quoteOrder: { customerId: "cust-1" },
    });

    const result = await service.markPaid("pay-1");
    expect(result.alreadyPaid).toBe(true);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });
});
