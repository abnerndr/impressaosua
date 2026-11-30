import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import {
  AuthProvider,
  QuoteItemType,
  QuoteOrderStatus,
  type ArtStyle,
  type Prisma,
} from "@prisma/client";
import { randomBytes } from "node:crypto";
import { PrismaService } from "../prisma/prisma.service";
import { WhatsappService } from "../whatsapp/whatsapp.service";
import { normalizeWhatsappNumber } from "../whatsapp/whatsapp.templates";

/** Estimativas provisórias até o pipeline 3D (T07) alimentar filamento/tempo reais. */
const DEFAULT_FILAMENT_G = 80;
const DEFAULT_PRINT_HOURS = 4;

export type CreateQuoteInput = {
  customerName: string;
  whatsapp: string;
  style: ArtStyle;
  optionalPrompt?: string;
};

@Injectable()
export class QuotesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
    private readonly whatsapp: WhatsappService,
  ) {}

  async create(input: CreateQuoteInput) {
    const customer = await this.findOrCreateGuestCustomer(input);
    const pricing = await this.prisma.pricingSettings.findUnique({
      where: { id: "default" },
    });

    const filamentG = DEFAULT_FILAMENT_G;
    const printHours = DEFAULT_PRINT_HOURS;
    const calculatedPrice = this.calculatePrice({
      filamentG,
      printHours,
      filamentCostPerGram: Number(pricing?.filamentCostPerGram ?? 0.12),
      printerHourCost: Number(pricing?.printerHourCost ?? 8),
      energyAndWearFactor: Number(pricing?.energyAndWearFactor ?? 1.15),
      profitMarginPct: Number(pricing?.profitMarginPct ?? 40),
    });

    const artProject = await this.prisma.artProject.create({
      data: {
        customerId: customer.id,
        style: input.style,
        sourcePhotoUrl: "pending://checkout-bootstrap",
        optionalPrompt: input.optionalPrompt ?? null,
        status: "checkout",
      },
    });

    const quote = await this.prisma.quoteOrder.create({
      data: {
        customerId: customer.id,
        itemType: QuoteItemType.custom_art,
        artProjectId: artProject.id,
        sizeCm: 15,
        estimatedFilamentG: filamentG,
        estimatedPrintHours: printHours,
        calculatedPrice,
        status: QuoteOrderStatus.pending_review,
      },
    });

    const alerts = await this.whatsapp.notifyNewQuote({
      quoteOrderId: quote.id,
      customerName: input.customerName,
      customerWhatsapp: input.whatsapp,
      style: input.style,
      optionalPrompt: input.optionalPrompt,
    });

    return {
      id: quote.id,
      status: quote.status,
      /** Preço prévio — sem filamento/tempo no payload público. */
      calculatedPrice: Number(quote.calculatedPrice),
      style: input.style,
      customerName: input.customerName,
      alerts: {
        recipientCount: alerts.recipientCount,
      },
    };
  }

  async approve(
    quoteId: string,
    adminId: string,
    input: {
      finalPrice: number;
      estimatedFilamentG?: number;
      estimatedPrintHours?: number;
    },
  ) {
    const quote = await this.prisma.quoteOrder.findUnique({
      where: { id: quoteId },
      include: { customer: true, artProject: true },
    });

    if (!quote) {
      throw new NotFoundException("Orçamento não encontrado");
    }

    if (quote.status !== QuoteOrderStatus.pending_review) {
      throw new BadRequestException(
        `Orçamento não está pendente de revisão (status=${quote.status})`,
      );
    }

    const customerWhatsapp = quote.customer.whatsapp;
    if (!customerWhatsapp) {
      throw new BadRequestException(
        "Cliente sem WhatsApp cadastrado para envio da aprovação",
      );
    }

    const paymentToken = randomBytes(24).toString("hex");
    const webOrigin =
      this.config.get<string>("WEB_ORIGIN") ?? "http://localhost:3000";
    const paymentUrl = `${webOrigin.replace(/\/$/, "")}/pagar/${paymentToken}`;

    const updateData: Prisma.QuoteOrderUpdateInput = {
      finalPrice: input.finalPrice,
      status: QuoteOrderStatus.approved_awaiting_payment,
      paymentToken,
      approvedByAdmin: { connect: { id: adminId } },
    };

    if (input.estimatedFilamentG !== undefined) {
      updateData.estimatedFilamentG = input.estimatedFilamentG;
    }
    if (input.estimatedPrintHours !== undefined) {
      updateData.estimatedPrintHours = input.estimatedPrintHours;
    }

    const updated = await this.prisma.quoteOrder.update({
      where: { id: quoteId },
      data: updateData,
    });

    const customerName =
      quote.customer.name ??
      quote.artProject?.optionalPrompt?.slice(0, 40) ??
      "cliente";

    const delivery = await this.whatsapp.notifyQuoteApproved({
      quoteOrderId: quote.id,
      customerName,
      customerWhatsapp,
      finalPrice: input.finalPrice,
      paymentUrl,
      approvedByAdminId: adminId,
    });

    return {
      id: updated.id,
      status: updated.status,
      finalPrice: Number(updated.finalPrice),
      paymentToken: updated.paymentToken,
      paymentUrl,
      whatsappDelivery: {
        notificationId: delivery.notificationId,
        deliveryStatus: delivery.deliveryStatus,
      },
    };
  }

  calculatePrice(input: {
    filamentG: number;
    printHours: number;
    filamentCostPerGram: number;
    printerHourCost: number;
    energyAndWearFactor: number;
    profitMarginPct: number;
  }): number {
    const base =
      (input.filamentG * input.filamentCostPerGram +
        input.printHours * input.printerHourCost) *
      input.energyAndWearFactor;
    const withMargin = base * (1 + input.profitMarginPct / 100);
    return Math.round(withMargin * 100) / 100;
  }

  /**
   * Cliente provisório vinculado ao WhatsApp até o fluxo OAuth (T03)
   * associar a conta real.
   */
  private async findOrCreateGuestCustomer(input: CreateQuoteInput) {
    const digits = normalizeWhatsappNumber(input.whatsapp);
    const providerUserId = `guest-wa:${digits}`;
    const email = `wa.${digits}@guest.impressaosua.local`;

    const existing = await this.prisma.customer.findUnique({
      where: {
        authProvider_providerUserId: {
          authProvider: AuthProvider.google,
          providerUserId,
        },
      },
    });

    if (existing) {
      return this.prisma.customer.update({
        where: { id: existing.id },
        data: {
          name: input.customerName,
          whatsapp: input.whatsapp,
        },
      });
    }

    return this.prisma.customer.create({
      data: {
        name: input.customerName,
        email,
        whatsapp: input.whatsapp,
        authProvider: AuthProvider.google,
        providerUserId,
      },
    });
  }
}
