import { Controller, Get } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { StorageService } from "./storage.service";

/** Endpoint leve para smoke-test do storage (sem upload). */
@Controller("storage")
export class StorageController {
  constructor(
    private readonly storage: StorageService,
    private readonly config: ConfigService,
  ) {}

  @Get("health")
  getHealth() {
    const bucket = this.config.get<string>("S3_BUCKET") ?? "impressaosua";
    const endpoint = this.config.get<string>("S3_ENDPOINT") ?? null;
    const sampleKey = this.storage.buildObjectKey("health", "ping.txt", "text/plain");
    return {
      status: "ok" as const,
      bucket,
      endpoint,
      sampleKey,
      publicUrl: this.storage.getPublicUrl(sampleKey),
    };
  }
}
