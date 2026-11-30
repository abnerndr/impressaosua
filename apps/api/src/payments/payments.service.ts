import {
  BadRequestException,
  Inject,
  Injectable,
  Logger,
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
import type { PaymentMethodChoice } from "@impressaosua/shared";
import { PrismaService } from "../prisma/prisma.service";
import {
  ABACATE_CLIENT,
  type AbacatePayClient,
} from "./abacate-client.interface";
import { ASAAS_CLIENT, type AsaasClient } from "./asaas-client.interface";
import {
  validateAbacateWebhookSecret,
  validateAsaasWebhookToken,
  verifyAbacateWebhookSignature,
} from "./webhook-security";

const ASAAS_PAID_EVENTS = new Set([
  "PAYMENT_CONFIRMED",
  "PAYMENT_RECEIVED",
]);

const ABACATE_PAID_EVENTS = new Set([
  "transparent.completed",
  "checkout.completed",
]);

export type PublicPaymentPage = {
  token: string;
  status: QuoteOrderStatus;
  finalPrice: number;
  customerName: string | null;
  itemType: string;
  alreadyPaid: boolean;
  /** Cobrança pendente existente (se houver) — sem dados internos de custo. */
  pendingCharge: {
    method: PaymentMethod;
    provider: PaymentProvider;
    paymentUrl: string | null;
    pixQrCode: string | null;
    status: PaymentStatus;
  } | null;
};

@Injectable()
export class PaymentsService {
  private readonly logger = new Logger(PaymentsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
    @Inject(ASAAS_CLIENT) private readonly asaas: AsaasClient,
    @Inject(ABACATE_CLIENT) private readonly abacate: AbacatePayClient,
  ) {}

  /**
   * Dados públicos da página `/pagar/[token]`.
   * Nunca inclui filamento (g) nem tempo de impressão (h).
   */
  async getByToken(token: string): Promise<PublicPaymentPage> {
    const quote = await this.prisma.quoteOrder.findUnique({
      where: { paymentToken: token },
      include: {
        customer: true,
        payments: {
          orderBy: { createdAt: "desc" },
          take: 5,
        },
      },
    });

    if (!quote) {
      throw new NotFoundException("Link de pagamento inválido ou expirado");
    }

    const alreadyPaid =
      quote.status === QuoteOrderStatus.paid ||
      quote.status === QuoteOrderStatus.printing ||
      quote.status === QuoteOrderStatus.shipped ||
      quote.payments.some((p) => p.status === PaymentStatus.paid);

    const pending = quote.payments.find(
      (p) => p.status === PaymentStatus.pending,
    );

    return {
      token,
      status: quote.status,
      finalPrice: Number(quote.finalPrice ?? quote.calculatedPrice),
      customerName: quote.customer.name,
      itemType: quote.itemType,
      alreadyPaid,
      pendingCharge: pending
        ? {
            method: pending.method,
            provider: pending.provider,
            paymentUrl: pending.paymentUrl,
            pixQrCode: pending.pixQrCode,
            status: pending.status,
          }
        : null,
    };
  }

  /**
   * Gera cobrança Pix (AbacatePay) ou Cartão (Asaas) para o token.
   */
  async createCharge(token: string, method: PaymentMethodChoice) {
    const quote = await this.prisma.quoteOrder.findUnique({
      where: { paymentToken: token },
      include: { customer: true, payments: true },
    });

    if (!quote) {
      throw new NotFoundException("Link de pagamento inválido ou expirado");
    }

    if (quote.status === QuoteOrderStatus.pending_review) {
      throw new BadRequestException("Orçamento ainda não foi aprovado");
    }

    if (
      quote.status === QuoteOrderStatus.paid ||
      quote.status === QuoteOrderStatus.printing ||
      quote.status === QuoteOrderStatus.shipped
    ) {
      throw new BadRequestException("Este orçamento já foi pago");
    }

    if (quote.status !== QuoteOrderStatus.approved_awaiting_payment) {
      throw new BadRequestException(
        `Orçamento não está aguardando pagamento (status=${quote.status})`,
      );
    }

    const finalPrice = Number(quote.finalPrice ?? quote.calculatedPrice);
    if (!finalPrice || finalPrice <= 0) {
      throw new BadRequestException("Valor do orçamento inválido");
    }

    // Reutiliza cobrança pendente do mesmo método, se já existir.
    const existing = quote.payments.find(
      (p) =>
        p.status === PaymentStatus.pending &&
        p.method ===
          (method === "pix" ? PaymentMethod.pix : PaymentMethod.credit_card),
    );
    if (existing?.externalId) {
      return this.toChargeResponse(existing);
    }

    if (method === "credit_card") {
      return this.createAsaasCharge(quote, finalPrice);
    }
    return this.createAbacatePixCharge(quote, finalPrice);
  }

  async handleAsaasWebhook(
    accessToken: string | undefined,
    body: Record<string, unknown>,
  ) {
    const expected =
      this.config.get<string>("ASAAS_WEBHOOK_TOKEN") ??
      this.config.get<string>("ASAAS_WEBHOOK_AUTH_TOKEN") ??
      "";

    if (!validateAsaasWebhookToken(accessToken, expected)) {
      throw new UnauthorizedException("Token Asaas inválido");
    }

    const event = String(body.event ?? "");
    if (!ASAAS_PAID_EVENTS.has(event)) {
      return { ok: true, ignored: true, event };
    }

    const paymentPayload = body.payment as
      | { id?: string; externalReference?: string }
      | undefined;
    const externalId = paymentPayload?.id;
    const externalReference = paymentPayload?.externalReference;

    const result = await this.confirmPaymentByExternal({
      provider: PaymentProvider.asaas,
      externalId,
      paymentRecordId: externalReference,
    });

    return { ok: true, event, ...result };
  }

  async handleAbacateWebhook(input: {
    secretHeader?: string;
    secretQuery?: string;
    signatureHeader?: string;
    rawBody: Buffer | string;
    body: Record<string, unknown>;
  }) {
    const expectedSecret =
      this.config.get<string>("ABACATEPAY_WEBHOOK_SECRET") ?? "";
    const receivedSecret = input.secretHeader ?? input.secretQuery;

    if (!validateAbacateWebhookSecret(receivedSecret, expectedSecret)) {
      throw new UnauthorizedException("Secret AbacatePay inválido");
    }

    const skipSignature =
      (this.config.get<string>("ABACATEPAY_SKIP_SIGNATURE") ?? "")
        .toLowerCase() === "true";

    if (
      !skipSignature &&
      !verifyAbacateWebhookSignature(input.rawBody, input.signatureHeader)
    ) {
      throw new UnauthorizedException("Assinatura AbacatePay inválida");
    }

    const event = String(input.body.event ?? "");
    if (!ABACATE_PAID_EVENTS.has(event)) {
      return { ok: true, ignored: true, event };
    }

    const data = input.body.data as
      | {
          transparent?: { id?: string; metadata?: Record<string, string> };
          checkout?: { id?: string; metadata?: Record<string, string> };
        }
      | undefined;

    const transparent = data?.transparent;
    const checkout = data?.checkout;
    const externalId = transparent?.id ?? checkout?.id;
    const metadata = transparent?.metadata ?? checkout?.metadata;
    const paymentRecordId = metadata?.paymentId ?? metadata?.externalId;

    const result = await this.confirmPaymentByExternal({
      provider: PaymentProvider.abacatepay,
      externalId,
      paymentRecordId,
    });

    return { ok: true, event, ...result };
  }

  /**
   * Confirma pagamento: status paid no payment + quote, e has_purchased no cliente.
   */
  async markPaid(paymentId: string) {
    const payment = await this.prisma.payment.findUnique({
      where: { id: paymentId },
      include: { quoteOrder: true },
    });

    if (!payment) {
      throw new NotFoundException("Cobrança não encontrada");
    }

    if (payment.status === PaymentStatus.paid) {
      return {
        paymentId: payment.id,
        quoteOrderId: payment.quoteOrderId,
        alreadyPaid: true,
      };
    }

    const paidAt = new Date();

    await this.prisma.$transaction(async (tx) => {
      await tx.payment.update({
        where: { id: payment.id },
        data: {
          status: PaymentStatus.paid,
          paidAt,
        },
      });

      await tx.quoteOrder.update({
        where: { id: payment.quoteOrderId },
        data: { status: QuoteOrderStatus.paid },
      });

      await tx.customer.update({
        where: { id: payment.quoteOrder.customerId },
        data: { hasPurchased: true },
      });

      // Cancela outras cobranças pendentes do mesmo orçamento.
      await tx.payment.updateMany({
        where: {
          quoteOrderId: payment.quoteOrderId,
          id: { not: payment.id },
          status: PaymentStatus.pending,
        },
        data: { status: PaymentStatus.cancelled },
      });
    });

    this.logger.log(
      `Pagamento confirmado payment=${payment.id} quote=${payment.quoteOrderId}`,
    );

    return {
      paymentId: payment.id,
      quoteOrderId: payment.quoteOrderId,
      alreadyPaid: false,
      hasPurchased: true,
    };
  }

  private async createAsaasCharge(
    quote: {
      id: string;
      paymentToken: string | null;
      customer: {
        name: string | null;
        email: string;
        whatsapp: string | null;
      };
    },
    finalPrice: number,
  ) {
    const payment = await this.prisma.payment.create({
      data: {
        quoteOrderId: quote.id,
        provider: PaymentProvider.asaas,
        method: PaymentMethod.credit_card,
        status: PaymentStatus.pending,
      },
    });

    const webOrigin =
      this.config.get<string>("WEB_ORIGIN") ?? "http://localhost:3000";
    const successUrl = `${webOrigin.replace(/\/$/, "")}/pagar/${quote.paymentToken}?pago=1`;

    const result = await this.asaas.createCreditCardCharge({
      externalReference: payment.id,
      value: finalPrice,
      description: `Impressão Sua — orçamento ${quote.id}`,
      customerName: quote.customer.name ?? "Cliente Impressão Sua",
      customerEmail: quote.customer.email,
      customerWhatsapp: quote.customer.whatsapp,
      successUrl,
    });

    if (!result.ok || !result.externalId || !result.paymentUrl) {
      await this.prisma.payment.update({
        where: { id: payment.id },
        data: { status: PaymentStatus.failed },
      });
      throw new BadRequestException(
        `Falha ao criar cobrança Asaas: ${result.error ?? "unknown"}`,
      );
    }

    const updated = await this.prisma.payment.update({
      where: { id: payment.id },
      data: {
        externalId: result.externalId,
        paymentUrl: result.paymentUrl,
      },
    });

    return this.toChargeResponse(updated);
  }

  private async createAbacatePixCharge(
    quote: {
      id: string;
      customer: {
        name: string | null;
        email: string;
        whatsapp: string | null;
      };
    },
    finalPrice: number,
  ) {
    const payment = await this.prisma.payment.create({
      data: {
        quoteOrderId: quote.id,
        provider: PaymentProvider.abacatepay,
        method: PaymentMethod.pix,
        status: PaymentStatus.pending,
      },
    });

    const result = await this.abacate.createPixCharge({
      externalId: payment.id,
      valueReais: finalPrice,
      description: `Impressao Sua orcamento`,
      customerName: quote.customer.name ?? undefined,
      customerEmail: quote.customer.email,
      customerWhatsapp: quote.customer.whatsapp,
      metadata: {
        paymentId: payment.id,
        quoteOrderId: quote.id,
      },
    });

    if (!result.ok || !result.externalId || !result.pixQrCode) {
      await this.prisma.payment.update({
        where: { id: payment.id },
        data: { status: PaymentStatus.failed },
      });
      throw new BadRequestException(
        `Falha ao criar cobrança Pix AbacatePay: ${result.error ?? "unknown"}`,
      );
    }

    const updated = await this.prisma.payment.update({
      where: { id: payment.id },
      data: {
        externalId: result.externalId,
        pixQrCode: result.pixQrCode,
        paymentUrl: result.paymentUrl ?? null,
      },
    });

    return this.toChargeResponse(updated, result.pixQrCodeImage);
  }

  private async confirmPaymentByExternal(input: {
    provider: PaymentProvider;
    externalId?: string;
    paymentRecordId?: string;
  }) {
    let payment =
      (input.paymentRecordId
        ? await this.prisma.payment.findUnique({
            where: { id: input.paymentRecordId },
          })
        : null) ?? null;

    if (!payment && input.externalId) {
      payment = await this.prisma.payment.findFirst({
        where: {
          provider: input.provider,
          externalId: input.externalId,
        },
      });
    }

    if (!payment) {
      this.logger.warn(
        `Webhook ${input.provider}: cobrança não encontrada externalId=${input.externalId} ref=${input.paymentRecordId}`,
      );
      return { matched: false };
    }

    const confirmed = await this.markPaid(payment.id);
    return { matched: true, ...confirmed };
  }

  private toChargeResponse(
    payment: {
      id: string;
      method: PaymentMethod;
      provider: PaymentProvider;
      status: PaymentStatus;
      paymentUrl: string | null;
      pixQrCode: string | null;
      externalId: string | null;
    },
    pixQrCodeImage?: string,
  ) {
    return {
      paymentId: payment.id,
      method: payment.method,
      provider: payment.provider,
      status: payment.status,
      paymentUrl: payment.paymentUrl,
      pixQrCode: payment.pixQrCode,
      pixQrCodeImage: pixQrCodeImage ?? null,
      externalId: payment.externalId,
    };
  }
}
