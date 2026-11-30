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

  async listForAdmin(status?: QuoteOrderStatus) {
    const quotes = await this.prisma.quoteOrder.findMany({
      where: status ? { status } : undefined,
      orderBy: { createdAt: "desc" },
      include: {
        customer: true,
        artProject: true,
        catalogItem: true,
      },
    });

    return quotes.map((quote) => this.toAdminListItem(quote));
  }

  async getForAdmin(quoteId: string) {
    const quote = await this.prisma.quoteOrder.findUnique({
      where: { id: quoteId },
      include: {
        customer: true,
        catalogItem: true,
        artProject: {
          include: {
            models: { orderBy: { variationIndex: "asc" } },
            images: { orderBy: { variationIndex: "asc" } },
          },
        },
        approvedByAdmin: {
          select: { id: true, name: true, email: true },
        },
      },
    });

    if (!quote) {
      throw new NotFoundException("Orçamento não encontrado");
    }

    const approvedModel =
      quote.artProject?.models.find((m) => m.isApproved) ??
      quote.artProject?.models.find(
        (m) => m.id === quote.artProject?.approvedModelId,
      ) ??
      null;

    const pricing = await this.prisma.pricingSettings.findUnique({
      where: { id: "default" },
    });

    const suggestedPrice = this.calculatePrice({
      filamentG: Number(quote.estimatedFilamentG),
      printHours: Number(quote.estimatedPrintHours),
      filamentCostPerGram: Number(pricing?.filamentCostPerGram ?? 0.12),
      printerHourCost: Number(pricing?.printerHourCost ?? 8),
      energyAndWearFactor: Number(pricing?.energyAndWearFactor ?? 1.15),
      profitMarginPct: Number(pricing?.profitMarginPct ?? 40),
    });

    return {
      ...this.toAdminListItem(quote),
      suggestedPrice,
      catalogItem: quote.catalogItem
        ? {
            id: quote.catalogItem.id,
            slug: quote.catalogItem.slug,
            title: quote.catalogItem.title,
            previewGlbUrl: quote.catalogItem.previewGlbUrl,
            stlFileUrl: quote.catalogItem.stlFileUrl,
          }
        : null,
      artProject: quote.artProject
        ? {
            id: quote.artProject.id,
            style: quote.artProject.style,
            optionalPrompt: quote.artProject.optionalPrompt,
            sourcePhotoUrl: quote.artProject.sourcePhotoUrl,
            approvedModelId: quote.artProject.approvedModelId,
            models: quote.artProject.models.map((m) => ({
              id: m.id,
              variationIndex: m.variationIndex,
              provider3d: m.provider3d,
              glbUrl: m.glbUrl,
              stlUrl: m.stlUrl,
              isApproved: m.isApproved,
            })),
            images: quote.artProject.images.map((img) => ({
              id: img.id,
              variationIndex: img.variationIndex,
              imageUrl: img.imageUrl,
              isApproved: img.isApproved,
            })),
          }
        : null,
      approvedModel: approvedModel
        ? {
            id: approvedModel.id,
            glbUrl: approvedModel.glbUrl,
            stlUrl: approvedModel.stlUrl,
            variationIndex: approvedModel.variationIndex,
          }
        : quote.catalogItem?.previewGlbUrl
          ? {
              id: `catalog:${quote.catalogItem.id}`,
              glbUrl: quote.catalogItem.previewGlbUrl,
              stlUrl: quote.catalogItem.stlFileUrl,
              variationIndex: 1,
            }
          : null,
      approvedByAdmin: quote.approvedByAdmin,
    };
  }

  async updateEstimate(
    quoteId: string,
    input: {
      estimatedFilamentG?: number;
      estimatedPrintHours?: number;
      finalPrice?: number;
    },
  ) {
    const quote = await this.prisma.quoteOrder.findUnique({
      where: { id: quoteId },
    });

    if (!quote) {
      throw new NotFoundException("Orçamento não encontrado");
    }

    if (quote.status !== QuoteOrderStatus.pending_review) {
      throw new BadRequestException(
        "Só é possível editar estimativas de orçamentos pendentes",
      );
    }

    const filamentG =
      input.estimatedFilamentG ?? Number(quote.estimatedFilamentG);
    const printHours =
      input.estimatedPrintHours ?? Number(quote.estimatedPrintHours);

    const pricing = await this.prisma.pricingSettings.findUnique({
      where: { id: "default" },
    });

    const recalculated = this.calculatePrice({
      filamentG,
      printHours,
      filamentCostPerGram: Number(pricing?.filamentCostPerGram ?? 0.12),
      printerHourCost: Number(pricing?.printerHourCost ?? 8),
      energyAndWearFactor: Number(pricing?.energyAndWearFactor ?? 1.15),
      profitMarginPct: Number(pricing?.profitMarginPct ?? 40),
    });

    const updated = await this.prisma.quoteOrder.update({
      where: { id: quoteId },
      data: {
        estimatedFilamentG: filamentG,
        estimatedPrintHours: printHours,
        calculatedPrice: recalculated,
        finalPrice: input.finalPrice ?? quote.finalPrice ?? recalculated,
      },
      include: {
        customer: true,
        artProject: true,
        catalogItem: true,
      },
    });

    return this.toAdminListItem(updated);
  }

  async listPrintQueue() {
    const quotes = await this.prisma.quoteOrder.findMany({
      where: {
        status: {
          in: [
            QuoteOrderStatus.paid,
            QuoteOrderStatus.printing,
            QuoteOrderStatus.shipped,
          ],
        },
      },
      orderBy: { updatedAt: "desc" },
      include: {
        customer: true,
        artProject: {
          include: {
            models: true,
          },
        },
        catalogItem: true,
      },
    });

    return quotes.map((quote) => {
      const approvedModel =
        quote.artProject?.models.find((m) => m.isApproved) ??
        quote.artProject?.models.find(
          (m) => m.id === quote.artProject?.approvedModelId,
        ) ??
        null;

      return {
        ...this.toAdminListItem(quote),
        files: {
          glbUrl:
            approvedModel?.glbUrl ??
            quote.catalogItem?.previewGlbUrl ??
            null,
          stlUrl:
            approvedModel?.stlUrl ?? quote.catalogItem?.stlFileUrl ?? null,
        },
      };
    });
  }

  async updatePrintStatus(
    quoteId: string,
    status: "printing" | "shipped",
  ) {
    const quote = await this.prisma.quoteOrder.findUnique({
      where: { id: quoteId },
    });

    if (!quote) {
      throw new NotFoundException("Pedido não encontrado");
    }

    const allowedFrom: Record<"printing" | "shipped", QuoteOrderStatus[]> = {
      printing: [QuoteOrderStatus.paid, QuoteOrderStatus.printing],
      shipped: [
        QuoteOrderStatus.paid,
        QuoteOrderStatus.printing,
        QuoteOrderStatus.shipped,
      ],
    };

    if (!allowedFrom[status].includes(quote.status)) {
      throw new BadRequestException(
        `Não é possível mudar de ${quote.status} para ${status}`,
      );
    }

    const updated = await this.prisma.quoteOrder.update({
      where: { id: quoteId },
      data: { status },
      include: {
        customer: true,
        artProject: true,
        catalogItem: true,
      },
    });

    return this.toAdminListItem(updated);
  }

  async getPrintFiles(quoteId: string) {
    const quote = await this.prisma.quoteOrder.findUnique({
      where: { id: quoteId },
      include: {
        artProject: { include: { models: true } },
        catalogItem: true,
      },
    });

    if (!quote) {
      throw new NotFoundException("Pedido não encontrado");
    }

    const printableStatuses: QuoteOrderStatus[] = [
      QuoteOrderStatus.paid,
      QuoteOrderStatus.printing,
      QuoteOrderStatus.shipped,
    ];
    if (!printableStatuses.includes(quote.status)) {
      throw new BadRequestException(
        "Arquivos 3D só estão disponíveis após o pagamento",
      );
    }

    const approvedModel =
      quote.artProject?.models.find((m) => m.isApproved) ??
      quote.artProject?.models.find(
        (m) => m.id === quote.artProject?.approvedModelId,
      ) ??
      null;

    return {
      quoteOrderId: quote.id,
      status: quote.status,
      glbUrl: approvedModel?.glbUrl ?? quote.catalogItem?.previewGlbUrl ?? null,
      stlUrl: approvedModel?.stlUrl ?? quote.catalogItem?.stlFileUrl ?? null,
    };
  }

  private toAdminListItem(quote: {
    id: string;
    status: QuoteOrderStatus;
    itemType: QuoteItemType;
    sizeCm: Prisma.Decimal | number;
    estimatedFilamentG: Prisma.Decimal | number;
    estimatedPrintHours: Prisma.Decimal | number;
    calculatedPrice: Prisma.Decimal | number;
    finalPrice: Prisma.Decimal | number | null;
    paymentToken: string | null;
    createdAt: Date;
    updatedAt?: Date;
    customer: {
      name: string | null;
      whatsapp: string | null;
      email?: string | null;
    };
    artProject?: { style: ArtStyle } | null;
    catalogItem?: { title: string } | null;
  }) {
    return {
      id: quote.id,
      status: quote.status,
      itemType: quote.itemType,
      customerName: quote.customer.name,
      customerWhatsapp: quote.customer.whatsapp,
      customerEmail: quote.customer.email ?? null,
      style: quote.artProject?.style ?? null,
      catalogTitle: quote.catalogItem?.title ?? null,
      sizeCm: Number(quote.sizeCm),
      estimatedFilamentG: Number(quote.estimatedFilamentG),
      estimatedPrintHours: Number(quote.estimatedPrintHours),
      calculatedPrice: Number(quote.calculatedPrice),
      finalPrice: quote.finalPrice == null ? null : Number(quote.finalPrice),
      paymentToken: quote.paymentToken,
      createdAt: quote.createdAt.toISOString(),
      updatedAt: quote.updatedAt?.toISOString(),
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
