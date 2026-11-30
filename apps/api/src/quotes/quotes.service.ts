import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import {
  ART_STYLE_LABELS,
  type ArtStyle,
  type CheckoutQuoteRequest,
  type CheckoutQuoteResponse,
} from "@impressaosua/shared";
import { createHash } from "node:crypto";
import { PrismaService } from "../prisma/prisma.service";
import { QuotaService } from "../quota/quota.service";

@Injectable()
export class QuotesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly quota: QuotaService,
  ) {}

  /**
   * Cria orçamento prévio. Filamento/tempo ficam só no banco —
   * a resposta pública nunca os inclui (T10).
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

    const calculatedPrice = await this.calculatePrice(
      scaledFilament,
      scaledHours,
    );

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
    const calculatedPrice = await this.calculatePrice(
      scaledFilament,
      scaledHours,
    );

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

  private async calculatePrice(
    filamentG: number,
    printHours: number,
  ): Promise<number> {
    const settings = await this.prisma.pricingSettings.findUnique({
      where: { id: "default" },
    });
    const costPerGram = toNumber(settings?.filamentCostPerGram) ?? 0.35;
    const hourCost = toNumber(settings?.printerHourCost) ?? 12;
    const factor = toNumber(settings?.energyAndWearFactor) ?? 1.15;
    const marginPct = toNumber(settings?.profitMarginPct) ?? 35;

    const base = filamentG * costPerGram + printHours * hourCost * factor;
    const withMargin = base * (1 + marginPct / 100);
    return Math.round(withMargin * 100) / 100;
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
