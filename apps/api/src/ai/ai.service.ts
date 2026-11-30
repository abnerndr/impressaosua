import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import type {
  ApproveArtImageResponse,
  ApproveArtModelResponse,
  ArtStyle,
  Generate2dResponse,
  Generate3dInternalResponse,
  Generate3dResponse,
  QuotaDecision,
} from "@impressaosua/shared";
import {
  ART_IMAGE_VARIATION_COUNT,
  ART_MODEL_VARIATION_COUNT,
} from "@impressaosua/shared";
import { PrismaService } from "../prisma/prisma.service";
import { QuotaService } from "../quota/quota.service";
import { StorageService } from "../storage/storage.service";
import {
  aggregatePrintEstimates,
  estimateFromVolumeCm3,
} from "./estimate/print-estimate";
import { buildVariationPrompts } from "./prompts/style-prompts";
import { createImageGenerationTool } from "./tools/image-generation.tool";
import { FalImageProvider } from "./tools/fal-image.provider";
import { GeminiImageProvider } from "./tools/gemini-image.provider";
import type { ImageProvider } from "./tools/image-provider.interface";
import { MockImageProvider } from "./tools/mock-image.provider";
import { Model3dPairService } from "./tools/model3d/model3d-pair.service";

export type Generate2dInput = {
  sourcePhotoUrl: string;
  style: ArtStyle;
  optionalPrompt?: string;
  customerId?: string | null;
  anonymousSessionToken?: string | null;
  clientIp?: string | null;
};

@Injectable()
export class AiService {
  private readonly provider: ImageProvider;

  constructor(
    private readonly prisma: PrismaService,
    private readonly quota: QuotaService,
    private readonly storage: StorageService,
    private readonly config: ConfigService,
    private readonly mockProvider: MockImageProvider,
    private readonly geminiProvider: GeminiImageProvider,
    private readonly falProvider: FalImageProvider,
    private readonly model3dPair: Model3dPairService,
  ) {
    this.provider = this.resolveProvider();
  }

  /** Tool LangChain 2D ativa (plugável). */
  getImageGenerationTool() {
    return createImageGenerationTool(this.provider);
  }

  /** Tool LangChain Image-to-3D (slot A por padrão). */
  getImageTo3dTool() {
    return this.model3dPair.getImageTo3dTool("A");
  }

  getActiveProviderName(): string {
    return this.provider.name;
  }

  getActive3dProviderNames(): { a: string; b: string } {
    return this.model3dPair.getProviderNames();
  }

  /**
   * Cadeia: cota → projeto → 3 prompts calibrados → Tool de imagem ×3 → S3 + art_images.
   */
  async generate2dImages(
    input: Generate2dInput,
  ): Promise<{ response: Generate2dResponse; quota: QuotaDecision }> {
    const quotaDecision = await this.quota.authorizeGenerationOrThrow({
      customerId: input.customerId,
      anonymousSessionToken: input.anonymousSessionToken,
      clientIp: input.clientIp,
    });

    let anonymousSessionId: string | null = null;
    if (!input.customerId && quotaDecision.anonymousSessionToken) {
      const hash = this.quota.hashSessionToken(
        quotaDecision.anonymousSessionToken,
      );
      const session = await this.prisma.anonymousSession.findUnique({
        where: { sessionTokenHash: hash },
      });
      anonymousSessionId = session?.id ?? null;
    }

    const project = await this.prisma.artProject.create({
      data: {
        customerId: input.customerId ?? null,
        anonymousSessionId,
        style: input.style,
        sourcePhotoUrl: input.sourcePhotoUrl,
        optionalPrompt: input.optionalPrompt?.trim() || null,
        status: "generating_2d",
      },
    });

    const variations = buildVariationPrompts(
      input.style,
      input.optionalPrompt,
    );

    if (variations.length !== ART_IMAGE_VARIATION_COUNT) {
      throw new BadRequestException(
        `Esperado ${ART_IMAGE_VARIATION_COUNT} variações de prompt`,
      );
    }

    const savedImages: Generate2dResponse["images"] = [];

    try {
      for (const variation of variations) {
        const generated = await this.provider.generate({
          prompt: variation.prompt,
          referenceImageUrl: input.sourcePhotoUrl,
          variationIndex: variation.variationIndex,
          style: input.style,
        });

        const uploaded = await this.uploadGeneratedImage({
          projectId: project.id,
          variationIndex: variation.variationIndex,
          buffer: generated.buffer,
          contentType: generated.contentType,
        });

        const row = await this.prisma.artImage.create({
          data: {
            artProjectId: project.id,
            variationIndex: variation.variationIndex,
            imageUrl: uploaded.url,
            promptUsed: variation.prompt,
            isApproved: false,
          },
        });

        savedImages.push({
          id: row.id,
          variationIndex: variation.variationIndex,
          imageUrl: row.imageUrl,
          promptUsed: row.promptUsed,
          isApproved: row.isApproved,
        });
      }

      const updated = await this.prisma.artProject.update({
        where: { id: project.id },
        data: { status: "awaiting_image_approval" },
      });

      const response: Generate2dResponse = {
        projectId: updated.id,
        style: input.style,
        status: updated.status,
        optionalPrompt: updated.optionalPrompt,
        sourcePhotoUrl: updated.sourcePhotoUrl,
        images: savedImages,
        quota: {
          code: quotaDecision.code,
          message: quotaDecision.message,
          generationsUsed: quotaDecision.generationsUsed,
          generationsLimit: quotaDecision.generationsLimit,
        },
      };

      return { response, quota: quotaDecision };
    } catch (error) {
      await this.prisma.artProject.update({
        where: { id: project.id },
        data: { status: "cancelled" },
      });
      throw error;
    }
  }

  /**
   * Aprova exatamente 1 imagem para a etapa 3D.
   * Rejeita se o projeto já tiver imagem aprovada ou se a imagem não pertencer ao projeto.
   */
  async approveImage(params: {
    projectId: string;
    imageId: string;
    customerId?: string | null;
    anonymousSessionToken?: string | null;
  }): Promise<ApproveArtImageResponse> {
    const project = await this.prisma.artProject.findUnique({
      where: { id: params.projectId },
      include: { images: { orderBy: { variationIndex: "asc" } } },
    });

    if (!project) {
      throw new NotFoundException("Projeto de arte não encontrado");
    }

    await this.assertProjectAccess(project, params);

    if (project.status !== "awaiting_image_approval") {
      throw new BadRequestException({
        code: "INVALID_PROJECT_STATUS",
        message: `Projeto em status "${project.status}" — só é possível aprovar imagem em awaiting_image_approval`,
      });
    }

    if (project.approvedImageId) {
      throw new BadRequestException({
        code: "IMAGE_ALREADY_APPROVED",
        message: "Este projeto já possui exatamente 1 imagem aprovada",
      });
    }

    const target = project.images.find((img) => img.id === params.imageId);
    if (!target) {
      throw new NotFoundException("Imagem não pertence a este projeto");
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.artImage.updateMany({
        where: { artProjectId: project.id },
        data: { isApproved: false },
      });
      await tx.artImage.update({
        where: { id: target.id },
        data: { isApproved: true },
      });
      await tx.artProject.update({
        where: { id: project.id },
        data: {
          approvedImageId: target.id,
          // Pronto para T07 (geração 3D a partir da imagem aprovada).
          status: "generating_3d",
        },
      });
    });

    const images = await this.prisma.artImage.findMany({
      where: { artProjectId: project.id },
      orderBy: { variationIndex: "asc" },
    });

    const approvedCount = images.filter((i) => i.isApproved).length;
    if (approvedCount !== 1) {
      throw new BadRequestException(
        "Invariante violada: deve existir exatamente 1 imagem aprovada",
      );
    }

    return {
      projectId: project.id,
      approvedImageId: target.id,
      status: "generating_3d",
      images: images.map((img) => ({
        id: img.id,
        variationIndex: img.variationIndex as 1 | 2 | 3,
        imageUrl: img.imageUrl,
        promptUsed: img.promptUsed,
        isApproved: img.isApproved,
      })),
    };
  }

  /**
   * A partir da imagem 2D aprovada: gera 2 modelos `.glb` (par de provedores),
   * salva em `art_models` + S3 e registra estimativas de filamento/tempo.
   *
   * **Não consome cota** — falhas de API 3D não queimam geração do usuário.
   * Status esperado: `generating_3d` (após approve-image). Idempotente se já
   * houver 2 modelos e status `awaiting_model_approval`.
   */
  async generate3dModels(params: {
    projectId: string;
    customerId?: string | null;
    anonymousSessionToken?: string | null;
  }): Promise<Generate3dInternalResponse> {
    const project = await this.prisma.artProject.findUnique({
      where: { id: params.projectId },
      include: {
        images: { orderBy: { variationIndex: "asc" } },
        models: { orderBy: { variationIndex: "asc" } },
      },
    });

    if (!project) {
      throw new NotFoundException("Projeto de arte não encontrado");
    }

    await this.assertProjectAccess(project, params);

    if (
      project.status === "awaiting_model_approval" &&
      project.models.length === ART_MODEL_VARIATION_COUNT
    ) {
      return this.toGenerate3dResponse(project);
    }

    if (project.status !== "generating_3d") {
      throw new BadRequestException({
        code: "INVALID_PROJECT_STATUS",
        message: `Projeto em status "${project.status}" — só é possível gerar 3D em generating_3d`,
      });
    }

    if (!project.approvedImageId) {
      throw new BadRequestException({
        code: "NO_APPROVED_IMAGE",
        message: "Projeto sem imagem 2D aprovada",
      });
    }

    const approved = project.images.find(
      (img) => img.id === project.approvedImageId,
    );
    if (!approved) {
      throw new NotFoundException("Imagem aprovada não encontrada");
    }

    // Limpa modelos parciais de tentativas anteriores (retry após falha de API).
    if (project.models.length > 0) {
      await this.prisma.artModel.deleteMany({
        where: { artProjectId: project.id },
      });
    }

    const savedModels: Generate3dInternalResponse["models"] = [];

    try {
      const pair = await this.model3dPair.generatePair({
        imageUrl: approved.imageUrl,
        style: project.style,
      });

      for (const item of pair) {
        const uploaded = await this.uploadGeneratedModel({
          projectId: project.id,
          variationIndex: item.variationIndex,
          buffer: item.result.buffer,
        });

        const estimate = estimateFromVolumeCm3(item.result.volumeCm3Est);

        const row = await this.prisma.artModel.create({
          data: {
            artProjectId: project.id,
            variationIndex: item.variationIndex,
            provider3d: item.result.provider,
            glbUrl: uploaded.url,
            stlUrl: item.result.stlUrl ?? null,
            volumeCm3Est: estimate.volumeCm3,
            estimatedFilamentG: estimate.filamentG,
            estimatedPrintHours: estimate.printHours,
            isApproved: false,
            costUsdEst: item.result.costUsdEst ?? null,
          },
        });

        savedModels.push({
          id: row.id,
          variationIndex: item.variationIndex,
          provider3d: row.provider3d,
          glbUrl: row.glbUrl,
          stlUrl: row.stlUrl,
          volumeCm3Est: estimate.volumeCm3,
          estimatedFilamentG: estimate.filamentG,
          estimatedPrintHours: estimate.printHours,
          isApproved: row.isApproved,
          costUsdEst:
            item.result.costUsdEst !== undefined
              ? item.result.costUsdEst
              : null,
        });
      }

      if (savedModels.length !== ART_MODEL_VARIATION_COUNT) {
        throw new BadRequestException(
          `Esperado ${ART_MODEL_VARIATION_COUNT} modelos 3D`,
        );
      }

      const updated = await this.prisma.artProject.update({
        where: { id: project.id },
        data: { status: "awaiting_model_approval" },
      });

      const printEstimate = aggregatePrintEstimates(
        savedModels.map((m) => m.volumeCm3Est ?? 0),
      );

      return {
        projectId: updated.id,
        approvedImageId: approved.id,
        status: updated.status,
        models: savedModels,
        printEstimate,
      };
    } catch (error) {
      // Falha de API 3D: remove parciais, mantém generating_3d para retry.
      // Cota NÃO é tocada (já consumida na geração 2D, se aplicável).
      await this.prisma.artModel.deleteMany({
        where: { artProjectId: project.id },
      });
      await this.prisma.artProject.update({
        where: { id: project.id },
        data: { status: "generating_3d" },
      });
      throw error;
    }
  }

  async getProject(params: {
    projectId: string;
    customerId?: string | null;
    anonymousSessionToken?: string | null;
  }) {
    const project = await this.prisma.artProject.findUnique({
      where: { id: params.projectId },
      include: {
        images: { orderBy: { variationIndex: "asc" } },
        models: { orderBy: { variationIndex: "asc" } },
      },
    });
    if (!project) {
      throw new NotFoundException("Projeto de arte não encontrado");
    }
    await this.assertProjectAccess(project, params);
    return {
      projectId: project.id,
      style: project.style,
      status: project.status,
      optionalPrompt: project.optionalPrompt,
      sourcePhotoUrl: project.sourcePhotoUrl,
      approvedImageId: project.approvedImageId,
      approvedModelId: project.approvedModelId,
      images: project.images.map((img) => ({
        id: img.id,
        variationIndex: img.variationIndex as 1 | 2 | 3,
        imageUrl: img.imageUrl,
        promptUsed: img.promptUsed,
        isApproved: img.isApproved,
      })),
      // URLs .glb para o viewer; filamento/tempo omitidos no GET público (T10).
      models: project.models.map((m) => this.toPublicModel(m)),
    };
  }

  /**
   * Aprova exatamente 1 modelo 3D e avança o projeto para `checkout`.
   */
  async approveModel(params: {
    projectId: string;
    modelId: string;
    customerId?: string | null;
    anonymousSessionToken?: string | null;
  }): Promise<ApproveArtModelResponse> {
    const project = await this.prisma.artProject.findUnique({
      where: { id: params.projectId },
      include: { models: { orderBy: { variationIndex: "asc" } } },
    });

    if (!project) {
      throw new NotFoundException("Projeto de arte não encontrado");
    }

    await this.assertProjectAccess(project, params);

    if (project.status !== "awaiting_model_approval") {
      throw new BadRequestException({
        code: "INVALID_PROJECT_STATUS",
        message: `Projeto em status "${project.status}" — só é possível aprovar modelo em awaiting_model_approval`,
      });
    }

    if (project.approvedModelId) {
      throw new BadRequestException({
        code: "MODEL_ALREADY_APPROVED",
        message: "Este projeto já possui exatamente 1 modelo 3D aprovado",
      });
    }

    const target = project.models.find((m) => m.id === params.modelId);
    if (!target) {
      throw new NotFoundException("Modelo não pertence a este projeto");
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.artModel.updateMany({
        where: { artProjectId: project.id },
        data: { isApproved: false },
      });
      await tx.artModel.update({
        where: { id: target.id },
        data: { isApproved: true },
      });
      await tx.artProject.update({
        where: { id: project.id },
        data: {
          approvedModelId: target.id,
          status: "checkout",
        },
      });
    });

    const models = await this.prisma.artModel.findMany({
      where: { artProjectId: project.id },
      orderBy: { variationIndex: "asc" },
    });

    const approvedCount = models.filter((m) => m.isApproved).length;
    if (approvedCount !== 1) {
      throw new BadRequestException(
        "Invariante violada: deve existir exatamente 1 modelo aprovado",
      );
    }

    return {
      projectId: project.id,
      approvedModelId: target.id,
      status: "checkout",
      models: models.map((m) => this.toPublicModel(m)),
    };
  }

  /** Remove filamento/tempo/custo do payload HTTP público (T10). */
  toPublicGenerate3dResponse(
    internal: Generate3dInternalResponse,
  ): Generate3dResponse {
    return {
      projectId: internal.projectId,
      approvedImageId: internal.approvedImageId,
      status: internal.status,
      models: internal.models.map((m) => ({
        id: m.id,
        variationIndex: m.variationIndex,
        provider3d: m.provider3d,
        glbUrl: m.glbUrl,
        stlUrl: m.stlUrl,
        volumeCm3Est: m.volumeCm3Est ?? null,
        isApproved: m.isApproved,
      })),
    };
  }

  private toPublicModel(m: {
    id: string;
    variationIndex: number;
    provider3d: string;
    glbUrl: string;
    stlUrl: string | null;
    volumeCm3Est: { toNumber?: () => number } | number | null;
    isApproved: boolean;
  }) {
    const volume =
      m.volumeCm3Est === null || m.volumeCm3Est === undefined
        ? null
        : typeof m.volumeCm3Est === "number"
          ? m.volumeCm3Est
          : typeof m.volumeCm3Est.toNumber === "function"
            ? m.volumeCm3Est.toNumber()
            : Number(m.volumeCm3Est);

    return {
      id: m.id,
      variationIndex: m.variationIndex as 1 | 2,
      provider3d: m.provider3d,
      glbUrl: m.glbUrl,
      stlUrl: m.stlUrl,
      volumeCm3Est: volume,
      isApproved: m.isApproved,
    };
  }

  private toGenerate3dResponse(project: {
    id: string;
    approvedImageId: string | null;
    status: string;
    models: Array<{
      id: string;
      variationIndex: number;
      provider3d: string;
      glbUrl: string;
      stlUrl: string | null;
      volumeCm3Est: { toNumber?: () => number } | number | null;
      estimatedFilamentG: { toNumber?: () => number } | number | null;
      estimatedPrintHours: { toNumber?: () => number } | number | null;
      isApproved: boolean;
      costUsdEst: { toNumber?: () => number } | number | null;
    }>;
  }): Generate3dInternalResponse {
    const toNum = (
      v: { toNumber?: () => number } | number | null | undefined,
    ): number | null => {
      if (v === null || v === undefined) return null;
      if (typeof v === "number") return v;
      if (typeof v.toNumber === "function") return v.toNumber();
      return Number(v);
    };

    const models = project.models.map((m) => ({
      id: m.id,
      variationIndex: m.variationIndex as 1 | 2,
      provider3d: m.provider3d,
      glbUrl: m.glbUrl,
      stlUrl: m.stlUrl,
      volumeCm3Est: toNum(m.volumeCm3Est),
      estimatedFilamentG: toNum(m.estimatedFilamentG),
      estimatedPrintHours: toNum(m.estimatedPrintHours),
      isApproved: m.isApproved,
      costUsdEst: toNum(m.costUsdEst),
    }));

    const printEstimate = aggregatePrintEstimates(
      models.map((m) => m.volumeCm3Est ?? 0),
    );

    return {
      projectId: project.id,
      approvedImageId: project.approvedImageId ?? "",
      status: project.status,
      models,
      printEstimate,
    };
  }

  private async assertProjectAccess(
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
      return;
    }

    const raw = this.quota.resolveRawAnonymousToken(
      params.anonymousSessionToken,
    );
    if (!raw) {
      throw new ForbiddenException(
        "Sessão anônima necessária para este projeto",
      );
    }
    const hash = this.quota.hashSessionToken(raw);
    const session = await this.prisma.anonymousSession.findUnique({
      where: { sessionTokenHash: hash },
    });
    if (!session || session.id !== project.anonymousSessionId) {
      throw new ForbiddenException("Sessão anônima inválida para este projeto");
    }
  }

  private resolveProvider(): ImageProvider {
    const mode = (
      this.config.get<string>("AI_IMAGE_PROVIDER") ?? "mock"
    ).toLowerCase();
    if (mode === "gemini") return this.geminiProvider;
    if (mode === "fal") return this.falProvider;
    return this.mockProvider;
  }

  private async uploadGeneratedImage(params: {
    projectId: string;
    variationIndex: number;
    buffer: Buffer;
    contentType: string;
  }): Promise<{ key: string; url: string }> {
    const ext =
      params.contentType === "image/jpeg"
        ? "jpg"
        : params.contentType === "image/webp"
          ? "webp"
          : "png";
    const filename = `v${params.variationIndex}.${ext}`;

    // Em testes / sem credenciais S3: URL mock estável (não chama PutObject).
    const accessKey = this.config.get<string>("S3_ACCESS_KEY_ID");
    const secret = this.config.get<string>("S3_SECRET_ACCESS_KEY");
    if (!accessKey || !secret) {
      const key = `arts/${params.projectId}/2d/${filename}`;
      return {
        key,
        url: this.storage.getPublicUrl(key),
      };
    }

    return this.storage.upload({
      buffer: params.buffer,
      contentType: params.contentType,
      folder: `arts/${params.projectId}/2d`,
      filename,
    });
  }

  private async uploadGeneratedModel(params: {
    projectId: string;
    variationIndex: number;
    buffer: Buffer;
  }): Promise<{ key: string; url: string }> {
    const filename = `v${params.variationIndex}.glb`;
    const accessKey = this.config.get<string>("S3_ACCESS_KEY_ID");
    const secret = this.config.get<string>("S3_SECRET_ACCESS_KEY");
    if (!accessKey || !secret) {
      const key = `arts/${params.projectId}/3d/${filename}`;
      return {
        key,
        url: this.storage.getPublicUrl(key),
      };
    }

    return this.storage.upload({
      buffer: params.buffer,
      contentType: "model/gltf-binary",
      folder: `arts/${params.projectId}/3d`,
      filename,
    });
  }
}
