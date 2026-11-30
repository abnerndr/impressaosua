import { Injectable, Logger, OnModuleInit } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import {
  CreateBucketCommand,
  DeleteObjectCommand,
  GetObjectCommand,
  HeadBucketCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { randomUUID } from "node:crypto";
import { extname } from "node:path";

export type UploadInput = {
  buffer: Buffer;
  contentType: string;
  /** Prefixo lógico, ex.: arts/photos, catalog, models */
  folder: string;
  filename?: string;
};

@Injectable()
export class StorageService implements OnModuleInit {
  private readonly logger = new Logger(StorageService.name);
  private client!: S3Client;
  private bucket!: string;
  private publicBaseUrl?: string;

  constructor(private readonly config: ConfigService) {}

  async onModuleInit() {
    const endpoint = this.config.get<string>("S3_ENDPOINT");
    const region = this.config.get<string>("S3_REGION") ?? "auto";
    const accessKeyId = this.config.get<string>("S3_ACCESS_KEY_ID") ?? "";
    const secretAccessKey =
      this.config.get<string>("S3_SECRET_ACCESS_KEY") ?? "";
    const forcePathStyle =
      (this.config.get<string>("S3_FORCE_PATH_STYLE") ?? "true") === "true";

    this.bucket = this.config.get<string>("S3_BUCKET") ?? "impressaosua";
    this.publicBaseUrl = this.config.get<string>("S3_PUBLIC_BASE_URL");

    this.client = new S3Client({
      region,
      endpoint: endpoint || undefined,
      forcePathStyle,
      credentials:
        accessKeyId && secretAccessKey
          ? { accessKeyId, secretAccessKey }
          : undefined,
    });

    if (accessKeyId && secretAccessKey) {
      await this.ensureBucket();
    } else {
      this.logger.warn(
        "S3 credentials ausentes — StorageService em modo no-op até configurar .env",
      );
    }
  }

  private async ensureBucket() {
    try {
      await this.client.send(new HeadBucketCommand({ Bucket: this.bucket }));
    } catch {
      try {
        await this.client.send(
          new CreateBucketCommand({ Bucket: this.bucket }),
        );
        this.logger.log(`Bucket criado: ${this.bucket}`);
      } catch (error) {
        this.logger.warn(
          `Não foi possível garantir o bucket ${this.bucket}: ${String(error)}`,
        );
      }
    }
  }

  buildObjectKey(folder: string, filename?: string, contentType?: string) {
    const safeFolder = folder.replace(/^\/+|\/+$/g, "");
    const extension =
      filename && extname(filename)
        ? extname(filename)
        : contentTypeToExt(contentType);
    const name = filename
      ? filename.replace(/[^a-zA-Z0-9._-]/g, "_")
      : `${randomUUID()}${extension}`;
    return `${safeFolder}/${name}`;
  }

  async upload(input: UploadInput): Promise<{ key: string; url: string }> {
    const key = this.buildObjectKey(
      input.folder,
      input.filename,
      input.contentType,
    );

    await this.client.send(
      new PutObjectCommand({
        Bucket: this.bucket,
        Key: key,
        Body: input.buffer,
        ContentType: input.contentType,
      }),
    );

    return { key, url: this.getPublicUrl(key) };
  }

  async delete(key: string): Promise<void> {
    await this.client.send(
      new DeleteObjectCommand({ Bucket: this.bucket, Key: key }),
    );
  }

  async getSignedDownloadUrl(key: string, expiresInSeconds = 3600) {
    const command = new GetObjectCommand({ Bucket: this.bucket, Key: key });
    return getSignedUrl(this.client, command, { expiresIn: expiresInSeconds });
  }

  async getSignedUploadUrl(
    key: string,
    contentType: string,
    expiresInSeconds = 900,
  ) {
    const command = new PutObjectCommand({
      Bucket: this.bucket,
      Key: key,
      ContentType: contentType,
    });
    return getSignedUrl(this.client, command, { expiresIn: expiresInSeconds });
  }

  getPublicUrl(key: string) {
    if (this.publicBaseUrl) {
      return `${this.publicBaseUrl.replace(/\/$/, "")}/${key}`;
    }
    const endpoint = this.config.get<string>("S3_ENDPOINT");
    if (endpoint) {
      return `${endpoint.replace(/\/$/, "")}/${this.bucket}/${key}`;
    }
    return `s3://${this.bucket}/${key}`;
  }
}

function contentTypeToExt(contentType?: string) {
  switch (contentType) {
    case "image/jpeg":
      return ".jpg";
    case "image/png":
      return ".png";
    case "image/webp":
      return ".webp";
    case "model/gltf-binary":
      return ".glb";
    case "model/stl":
    case "application/sla":
      return ".stl";
    default:
      return "";
  }
}
