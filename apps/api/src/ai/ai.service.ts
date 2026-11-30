import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import type {
  ApproveArtImageResponse,
  ArtStyle,
  Generate2dResponse,
  QuotaDecision,
} from "@impressaosua/shared";
import { ART_IMAGE_VARIATION_COUNT } from "@impressaosua/shared";
import { PrismaService } from "../prisma/prisma.service";
import { QuotaService } from "../quota/quota.service";
import { StorageService } from "../storage/storage.service";
import { buildVariationPrompts } from "./prompts/style-prompts";
import { createImageGenerationTool } from "./tools/image-generation.tool";
import { FalImageProvider } from "./tools/fal-image.provider";
import { GeminiImageProvider } from "./tools/gemini-image.provider";
import type { ImageProvider } from "./tools/image-provider.interface";
import { MockImageProvider } from "./tools/mock-image.provider";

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
  ) {
    this.provider = this.resolveProvider();
  }

  /** Tool LangChain ativa (plugável). */
  getImageGenerationTool() {
    return createImageGenerationTool(this.provider);
  }

  getActiveProviderName(): string {
    return this.provider.name;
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

  async getProject(params: {
    projectId: string;
    customerId?: string | null;
    anonymousSessionToken?: string | null;
  }) {
    const project = await this.prisma.artProject.findUnique({
      where: { id: params.projectId },
      include: { images: { orderBy: { variationIndex: "asc" } } },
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
      images: project.images.map((img) => ({
        id: img.id,
        variationIndex: img.variationIndex as 1 | 2 | 3,
        imageUrl: img.imageUrl,
        promptUsed: img.promptUsed,
        isApproved: img.isApproved,
      })),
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
}
