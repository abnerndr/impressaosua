import {
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  Post,
  Req,
  Res,
} from "@nestjs/common";
import type { Request, Response } from "express";
import { AuthService } from "../auth/auth.service";
import {
  CUSTOMER_COOKIE_NAME,
  CustomerJwtService,
} from "../auth/customer-jwt.service";
import { ANON_COOKIE_NAME } from "../quota/anon-session-cookie.service";
import { QuotaService } from "../quota/quota.service";
import { StorageService } from "../storage/storage.service";
import { AiService } from "./ai.service";
import { ApproveImageDto } from "./dto/approve-image.dto";
import { ApproveModelDto } from "./dto/approve-model.dto";
import { Generate2dDto } from "./dto/generate-2d.dto";
import { UploadPhotoDto } from "./dto/upload-photo.dto";

/**
 * Pipeline LangChain: foto → 3 imagens 2D → aprovação → 2 modelos 3D.
 * Cota validada apenas na geração 2D (T05); falhas 3D não consomem cota (T07).
 * Respostas públicas nunca incluem filamento/tempo (T10).
 */
@Controller("ai")
export class AiController {
  constructor(
    private readonly ai: AiService,
    private readonly quota: QuotaService,
    private readonly jwt: CustomerJwtService,
    private readonly auth: AuthService,
    private readonly storage: StorageService,
  ) {}

  /** Metadados do pipeline (provedores 2D/3D ativos + Tools). */
  @Get("status")
  status() {
    const providers3d = this.ai.getActive3dProviderNames();
    return {
      provider: this.ai.getActiveProviderName(),
      variationCount: 3,
      tool: this.ai.getImageGenerationTool().name,
      providers3d,
      modelVariationCount: 2,
      tool3d: this.ai.getImageTo3dTool().name,
    };
  }

  /**
   * Upload da foto de referência (data URL → S3 ou URL mock).
   * Não consome cota.
   */
  @Post("upload-photo")
  @HttpCode(201)
  async uploadPhoto(@Body() body: UploadPhotoDto) {
    const parsed = parseDataUrl(body.dataUrl);
    const filename = body.filename ?? `photo${parsed.extension}`;
    const accessKey = process.env.S3_ACCESS_KEY_ID;
    const secret = process.env.S3_SECRET_ACCESS_KEY;

    if (!accessKey || !secret) {
      const key = this.storage.buildObjectKey(
        "arts/photos",
        filename,
        parsed.contentType,
      );
      return {
        url: this.storage.getPublicUrl(key),
        key,
        mock: true,
      };
    }

    const uploaded = await this.storage.upload({
      buffer: parsed.buffer,
      contentType: parsed.contentType,
      folder: "arts/photos",
      filename,
    });
    return { url: uploaded.url, key: uploaded.key, mock: false };
  }

  /**
   * Gera 3 imagens 2D distintas, salva em `art_images` + S3 (ou URL mock).
   * Consome 1 geração de cota (anônimo ou logado).
   */
  @Post("generate-2d")
  @HttpCode(201)
  async generate2d(
    @Body() body: Generate2dDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const customerId = await this.tryCustomerId(req);
    const anonSigned = this.anonCookie(req);
    const clientIp = this.clientIp(req);

    const { response, quota } = await this.ai.generate2dImages({
      sourcePhotoUrl: body.sourcePhotoUrl,
      style: body.style,
      optionalPrompt: body.optionalPrompt,
      customerId,
      anonymousSessionToken: anonSigned,
      clientIp,
    });

    if (!customerId && quota.anonymousSessionToken) {
      res.cookie(
        ANON_COOKIE_NAME,
        this.quota.signedAnonymousCookie(quota.anonymousSessionToken),
        this.quota.anonymousCookieOptions(),
      );
    }

    return response;
  }

  /** Detalhe do projeto + imagens 2D + modelos 3D (sem filamento/tempo). */
  @Get("projects/:projectId")
  async getProject(@Param("projectId") projectId: string, @Req() req: Request) {
    return this.ai.getProject({
      projectId,
      customerId: await this.tryCustomerId(req),
      anonymousSessionToken: this.anonCookie(req),
    });
  }

  /**
   * Aprova exatamente 1 imagem para a etapa 3D.
   * Status do projeto → `generating_3d`.
   */
  @Post("projects/:projectId/approve-image")
  @HttpCode(200)
  async approveImage(
    @Param("projectId") projectId: string,
    @Body() body: ApproveImageDto,
    @Req() req: Request,
  ) {
    return this.ai.approveImage({
      projectId,
      imageId: body.imageId,
      customerId: await this.tryCustomerId(req),
      anonymousSessionToken: this.anonCookie(req),
    });
  }

  /**
   * Gera 2 modelos 3D (`.glb`) a partir da imagem aprovada.
   * Não consome cota; falhas de API permitem retry sem queimar geração.
   * Resposta pública **sem** filamento/tempo (T10).
   */
  @Post("projects/:projectId/generate-3d")
  @HttpCode(201)
  async generate3d(
    @Param("projectId") projectId: string,
    @Req() req: Request,
  ) {
    const internal = await this.ai.generate3dModels({
      projectId,
      customerId: await this.tryCustomerId(req),
      anonymousSessionToken: this.anonCookie(req),
    });
    return this.ai.toPublicGenerate3dResponse(internal);
  }

  /**
   * Aprova exatamente 1 modelo 3D → status `checkout`.
   */
  @Post("projects/:projectId/approve-model")
  @HttpCode(200)
  async approveModel(
    @Param("projectId") projectId: string,
    @Body() body: ApproveModelDto,
    @Req() req: Request,
  ) {
    return this.ai.approveModel({
      projectId,
      modelId: body.modelId,
      customerId: await this.tryCustomerId(req),
      anonymousSessionToken: this.anonCookie(req),
    });
  }

  private async tryCustomerId(req: Request): Promise<string | null> {
    const cookies = (
      req as Request & { cookies?: Record<string, string> }
    ).cookies;
    const token =
      cookies?.[CUSTOMER_COOKIE_NAME] ??
      (req.headers.authorization?.startsWith("Bearer ")
        ? req.headers.authorization.slice("Bearer ".length).trim()
        : null);
    if (!token) {
      return null;
    }
    try {
      const payload = this.jwt.verifyCustomer(token);
      const customer = await this.auth.getCustomerById(payload.sub);
      return customer?.id ?? null;
    } catch {
      return null;
    }
  }

  private anonCookie(req: Request): string | null {
    const cookies = (
      req as Request & { cookies?: Record<string, string> }
    ).cookies;
    return cookies?.[ANON_COOKIE_NAME] ?? null;
  }

  private clientIp(req: Request): string | null {
    const forwarded = req.headers["x-forwarded-for"];
    if (typeof forwarded === "string" && forwarded.length > 0) {
      return forwarded.split(",")[0]?.trim() ?? null;
    }
    return req.ip ?? req.socket.remoteAddress ?? null;
  }
}

function parseDataUrl(input: string): {
  buffer: Buffer;
  contentType: string;
  extension: string;
} {
  const match = /^data:(image\/(?:jpeg|jpg|png|webp));base64,(.+)$/i.exec(
    input.trim(),
  );
  if (match) {
    const contentType = match[1]!.toLowerCase().replace("image/jpg", "image/jpeg");
    const buffer = Buffer.from(match[2]!, "base64");
    return {
      buffer,
      contentType,
      extension: contentType === "image/png" ? ".png" : contentType === "image/webp" ? ".webp" : ".jpg",
    };
  }

  // Base64 puro — assume JPEG.
  if (/^[A-Za-z0-9+/=\s]+$/.test(input) && input.replace(/\s/g, "").length > 32) {
    return {
      buffer: Buffer.from(input.replace(/\s/g, ""), "base64"),
      contentType: "image/jpeg",
      extension: ".jpg",
    };
  }

  throw new BadRequestException({
    code: "INVALID_PHOTO",
    message: "Envie uma data URL de imagem (jpeg/png/webp) ou base64 válido",
  });
}
