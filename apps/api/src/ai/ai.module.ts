import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { QuotaModule } from "../quota/quota.module";
import { StorageModule } from "../storage/storage.module";
import { AiController } from "./ai.controller";
import { AiService } from "./ai.service";
import { FalImageProvider } from "./tools/fal-image.provider";
import { GeminiImageProvider } from "./tools/gemini-image.provider";
import { MockImageProvider } from "./tools/mock-image.provider";

@Module({
  imports: [QuotaModule, StorageModule, AuthModule],
  controllers: [AiController],
  providers: [
    AiService,
    MockImageProvider,
    GeminiImageProvider,
    FalImageProvider,
  ],
  exports: [AiService],
})
export class AiModule {}
