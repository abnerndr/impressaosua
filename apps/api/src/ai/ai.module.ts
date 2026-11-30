import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { QuotaModule } from "../quota/quota.module";
import { StorageModule } from "../storage/storage.module";
import { AiController } from "./ai.controller";
import { AiService } from "./ai.service";
import { FalImageProvider } from "./tools/fal-image.provider";
import { GeminiImageProvider } from "./tools/gemini-image.provider";
import { MockImageProvider } from "./tools/mock-image.provider";
import { FalHunyuanProvider } from "./tools/model3d/fal-hunyuan.provider";
import { FalTrellisProvider } from "./tools/model3d/fal-trellis.provider";
import { MockModel3dProvider } from "./tools/model3d/mock-model3d.provider";
import { Model3dPairService } from "./tools/model3d/model3d-pair.service";
import { ReplicateHunyuanProvider } from "./tools/model3d/replicate-hunyuan.provider";
import { Tripo3dProvider } from "./tools/model3d/tripo3d.provider";

@Module({
  imports: [QuotaModule, StorageModule, AuthModule],
  controllers: [AiController],
  providers: [
    AiService,
    MockImageProvider,
    GeminiImageProvider,
    FalImageProvider,
    MockModel3dProvider,
    FalTrellisProvider,
    FalHunyuanProvider,
    Tripo3dProvider,
    ReplicateHunyuanProvider,
    Model3dPairService,
  ],
  exports: [AiService],
})
export class AiModule {}
