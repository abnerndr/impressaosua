import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import {
  ART_STYLE_LABELS,
  type ArtStyle,
  type CheckoutQuoteRequest,
  type CheckoutQuoteResponse,
} from "@impressaosua/shared";
import {
  AuthProvider,
  QuoteItemType,
  QuoteOrderStatus,
  type Prisma,
} from "@prisma/client";
import { createHash, randomBytes } from "node:crypto";
import { PrismaService } from "../prisma/prisma.service";
import { QuotaService } from "../quota/quota.service";
import { WhatsappService } from "../whatsapp/whatsapp.service";
import { normalizeWhatsappNumber } from "../whatsapp/whatsapp.templates";

/** Estimativas provisórias até o pipeline 3D alimentar filamento/tempo reais. */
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
    private readonly quota: QuotaService,
    private readonly config: ConfigService,
    private readonly whatsapp: WhatsappService,
  ) {}

  /**
   * Cria orçamento prévio (estúdio / catálogo). Filamento/tempo ficam só no banco —
   * a resposta pública nunca os inclui (T10). Dispara alerta WhatsApp/backoffice (T11).
   */
  async createCheckout(params: {
    body: CheckoutQuoteRequest;
    customerId?: string | null;
    anonymousSessionToken?: string | null;
  }): Promise<CheckoutQuoteResponse> {
    const body = params.body;

    if (body.artProjectId) {
      return this.createFromArtProject({
        body,
        customerId: params.customerId,
        anonymousSessionToken: params.anonymousSessionToken,
      });
    }

    if (body.catalogItemId) {
      return this.createFromCatalog({
        body,
        customerId: params.customerId,
      });
    }

    // Legado T01: eco sem persistir filamento (sem art/catalog).
    if (!body.style) {
      throw new BadRequestException("style é obrigatório sem artProjectId");
    }

    return {
      quoteId: `echo-${Date.now()}`,
      status: "pending_review",
      itemType: "custom_art",
      sizeCm: body.sizeCm,
      customerName: body.customerName,
      whatsapp: body.whatsapp,
      address: body.address,
      styleLabel: ART_STYLE_LABELS[body.style],
      estimatedPrice: null,
      message:
        "Solicitação recebida. Em breve confirmamos o valor pelo WhatsApp.",
    };
  }

  /**
   * Bootstrap legado (T11/T12) — cria projeto + orçamento e notifica equipe.
   * Mantido para testes e clientes que ainda usam o schema mínimo.
   */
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
        shippingAddress: "A confirmar via WhatsApp",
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
            approvedModel?.glbUrl ?? quote.catalogItem?.previewGlbUrl ?? null,
          stlUrl:
            approvedModel?.stlUrl ?? quote.catalogItem?.stlFileUrl ?? null,
        },
      };
    });
  }

  async updatePrintStatus(quoteId: string, status: "printing" | "shipped") {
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

  private async createFromArtProject(params: {
    body: CheckoutQuoteRequest;
    customerId?: string | null;
    anonymousSessionToken?: string | null;
  }): Promise<CheckoutQuoteResponse> {
    const { body } = params;
    const project = await this.prisma.artProject.findUnique({
      where: { id: body.artProjectId },
      include: {
        models: { orderBy: { variationIndex: "asc" } },
      },
    });

    if (!project) {
      throw new NotFoundException("Projeto de arte não encontrado");
    }

    await this.assertArtAccess(project, params);

    if (project.status !== "checkout" && project.status !== "quoted") {
      throw new BadRequestException({
        code: "INVALID_PROJECT_STATUS",
        message:
          "Aprove um modelo 3D antes de solicitar o orçamento (status checkout)",
      });
    }

    if (!project.approvedModelId) {
      throw new BadRequestException({
        code: "NO_APPROVED_MODEL",
        message: "Projeto sem modelo 3D aprovado",
      });
    }

    const approved = project.models.find((m) => m.id === project.approvedModelId);
    if (!approved) {
      throw new NotFoundException("Modelo aprovado não encontrado");
    }

    const filamentG = toNumber(approved.estimatedFilamentG) ?? 50;
    const printHours = toNumber(approved.estimatedPrintHours) ?? 4;
    const sizeFactor = Number(body.sizeCm) / 10;
    const scaledFilament = Math.round(filamentG * sizeFactor * 100) / 100;
    const scaledHours = Math.round(printHours * sizeFactor * 100) / 100;

    const pricing = await this.prisma.pricingSettings.findUnique({
      where: { id: "default" },
    });
    const calculatedPrice = this.calculatePrice({
      filamentG: scaledFilament,
      printHours: scaledHours,
      filamentCostPerGram: toNumber(pricing?.filamentCostPerGram) ?? 0.35,
      printerHourCost: toNumber(pricing?.printerHourCost) ?? 12,
      energyAndWearFactor: toNumber(pricing?.energyAndWearFactor) ?? 1.15,
      profitMarginPct: toNumber(pricing?.profitMarginPct) ?? 35,
    });

    const customerId = await this.resolveCustomerId({
      existingCustomerId: project.customerId ?? params.customerId,
      body,
    });

    const quote = await this.prisma.quoteOrder.create({
      data: {
        customerId,
        itemType: "custom_art",
        artProjectId: project.id,
        sizeCm: body.sizeCm,
        shippingAddress: body.address,
        estimatedFilamentG: scaledFilament,
        estimatedPrintHours: scaledHours,
        calculatedPrice,
        status: "pending_review",
      },
    });

    await this.prisma.customer.update({
      where: { id: customerId },
      data: {
        name: body.customerName,
        whatsapp: body.whatsapp,
      },
    });

    await this.prisma.artProject.update({
      where: { id: project.id },
      data: {
        status: "quoted",
        customerId,
      },
    });

    await this.whatsapp.notifyNewQuote({
      quoteOrderId: quote.id,
      customerName: body.customerName,
      customerWhatsapp: body.whatsapp,
      style: project.style as ArtStyle,
      optionalPrompt: project.optionalPrompt ?? undefined,
    });

    return {
      quoteId: quote.id,
      status: quote.status,
      itemType: "custom_art",
      sizeCm: Number(quote.sizeCm),
      customerName: body.customerName,
      whatsapp: body.whatsapp,
      address: body.address,
      styleLabel: ART_STYLE_LABELS[project.style as ArtStyle],
      estimatedPrice: calculatedPrice,
      message:
        "Orçamento prévio registrado. Nossa equipe revisa e confirma o valor pelo WhatsApp.",
    };
  }

  private async createFromCatalog(params: {
    body: CheckoutQuoteRequest;
    customerId?: string | null;
  }): Promise<CheckoutQuoteResponse> {
    const { body } = params;
    const item = await this.prisma.catalogItem.findFirst({
      where: { id: body.catalogItemId, active: true },
    });
    if (!item) {
      throw new NotFoundException("Item de catálogo não encontrado");
    }

    const filamentG = toNumber(item.estimatedFilamentG) ?? 50;
    const printHours = toNumber(item.estimatedPrintHours) ?? 4;
    const sizeFactor = Number(body.sizeCm) / 10;
    const scaledFilament = Math.round(filamentG * sizeFactor * 100) / 100;
    const scaledHours = Math.round(printHours * sizeFactor * 100) / 100;

    const pricing = await this.prisma.pricingSettings.findUnique({
      where: { id: "default" },
    });
    const calculatedPrice = this.calculatePrice({
      filamentG: scaledFilament,
      printHours: scaledHours,
      filamentCostPerGram: toNumber(pricing?.filamentCostPerGram) ?? 0.35,
      printerHourCost: toNumber(pricing?.printerHourCost) ?? 12,
      energyAndWearFactor: toNumber(pricing?.energyAndWearFactor) ?? 1.15,
      profitMarginPct: toNumber(pricing?.profitMarginPct) ?? 35,
    });

    const customerId = await this.resolveCustomerId({
      existingCustomerId: params.customerId,
      body,
    });

    const quote = await this.prisma.quoteOrder.create({
      data: {
        customerId,
        itemType: "catalog",
        catalogItemId: item.id,
        sizeCm: body.sizeCm,
        shippingAddress: body.address,
        estimatedFilamentG: scaledFilament,
        estimatedPrintHours: scaledHours,
        calculatedPrice,
        status: "pending_review",
      },
    });

    await this.prisma.customer.update({
      where: { id: customerId },
      data: {
        name: body.customerName,
        whatsapp: body.whatsapp,
      },
    });

    await this.whatsapp.notifyNewQuote({
      quoteOrderId: quote.id,
      customerName: body.customerName,
      customerWhatsapp: body.whatsapp,
      style: (body.style as ArtStyle | undefined) ?? "toy_box",
      optionalPrompt: `Catálogo: ${item.title}`,
    });

    return {
      quoteId: quote.id,
      status: quote.status,
      itemType: "catalog",
      sizeCm: Number(quote.sizeCm),
      customerName: body.customerName,
      whatsapp: body.whatsapp,
      address: body.address,
      styleLabel: item.title,
      estimatedPrice: calculatedPrice,
      message:
        "Pedido de catálogo registrado. Confirmamos o valor pelo WhatsApp em breve.",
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

  /**
   * Cliente logado ou “guest” sintetizado a partir do WhatsApp
   * (checkout anônimo sem alterar o enum AuthProvider).
   */
  private async resolveCustomerId(params: {
    existingCustomerId?: string | null;
    body: CheckoutQuoteRequest;
  }): Promise<string> {
    if (params.existingCustomerId) {
      return params.existingCustomerId;
    }

    const digits = params.body.whatsapp.replace(/\D/g, "");
    const providerUserId = `guest-checkout:${digits}`;
    const email = `guest+${digits}@checkout.impressaosua.local`;

    const existing = await this.prisma.customer.findFirst({
      where: {
        OR: [{ email }, { authProvider: "google", providerUserId }],
      },
    });
    if (existing) {
      return existing.id;
    }

    const created = await this.prisma.customer.create({
      data: {
        email,
        name: params.body.customerName,
        whatsapp: params.body.whatsapp,
        authProvider: "google",
        providerUserId,
        hasPurchased: false,
      },
    });
    return created.id;
  }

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

  private async assertArtAccess(
    project: {
      customerId: string | null;
      anonymousSessionId: string | null;
    },
    params: {
      customerId?: string | null;
      anonymousSessionToken?: string | null;
    },
  ): Promise<void> {
    if (project.customerId) {
      if (!params.customerId || params.customerId !== project.customerId) {
        throw new ForbiddenException("Sem acesso a este projeto");
      }
      return;
    }

    if (!project.anonymousSessionId) {
      throw new ForbiddenException("Projeto sem sessão vinculada");
    }

    const raw = this.quota.resolveRawAnonymousToken(
      params.anonymousSessionToken,
    );
    if (!raw) {
      throw new ForbiddenException("Sessão anônima necessária para este projeto");
    }

    const hash = this.quota.hashSessionToken(raw);
    const session = await this.prisma.anonymousSession.findUnique({
      where: { sessionTokenHash: hash },
    });
    if (!session || session.id !== project.anonymousSessionId) {
      throw new ForbiddenException("Sessão anônima inválida para este projeto");
    }
  }
}

function toNumber(
  v: { toNumber?: () => number } | number | string | null | undefined,
): number | null {
  if (v === null || v === undefined) return null;
  if (typeof v === "number") return v;
  if (typeof v === "string") return Number(v);
  if (typeof v.toNumber === "function") return v.toNumber();
  return Number(v);
}

/** Utilitário exportado para testes (hash estável de WhatsApp). */
export function guestCheckoutFingerprint(whatsapp: string): string {
  return createHash("sha256").update(whatsapp.replace(/\D/g, "")).digest("hex");
}
