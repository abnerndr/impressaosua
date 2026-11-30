import { Injectable, Logger, ServiceUnavailableException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import type {
  GenerateModel3dInput,
  GenerateModel3dResult,
  Model3dProvider,
} from "./model3d-provider.interface";

/**
 * Adapter opcional Replicate Hunyuan3D-2 — fallback pay-per-use.
 * Placeholder até configurar secrets.
 * Ref: https://replicate.com/tencent/hunyuan3d-2
 */
@Injectable()
export class ReplicateHunyuanProvider implements Model3dProvider {
  readonly name = "replicate-hunyuan";
  private readonly logger = new Logger(ReplicateHunyuanProvider.name);

  constructor(private readonly config: ConfigService) {}

  async generate(input: GenerateModel3dInput): Promise<GenerateModel3dResult> {
    const token = this.config.get<string>("REPLICATE_API_TOKEN");
    if (!token) {
      throw new ServiceUnavailableException(
        "REPLICATE_API_TOKEN não configurada — use AI_3D_PROVIDER=mock em local/testes",
      );
    }

    this.logger.warn(
      `ReplicateHunyuanProvider chamado (variação ${input.variationIndex}) mas HTTP real ainda não implementado — use AI_3D_PROVIDER=mock`,
    );
    throw new ServiceUnavailableException(
      "Provedor Replicate Hunyuan3D ainda não implementado com chamadas HTTP — use AI_3D_PROVIDER=mock",
    );
  }
}
