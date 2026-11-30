import { Injectable, Logger, ServiceUnavailableException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import type {
  GenerateModel3dInput,
  GenerateModel3dResult,
  Model3dProvider,
} from "./model3d-provider.interface";

/**
 * Adapter fal.ai Hunyuan 3D 2.1 — placeholder até configurar secrets.
 * Custo estimado: US$ 0,05 / geração.
 * Ref: https://fal.ai/models/fal-ai/hunyuan3d/v2
 */
@Injectable()
export class FalHunyuanProvider implements Model3dProvider {
  readonly name = "fal-hunyuan";
  private readonly logger = new Logger(FalHunyuanProvider.name);

  constructor(private readonly config: ConfigService) {}

  async generate(input: GenerateModel3dInput): Promise<GenerateModel3dResult> {
    const apiKey = this.config.get<string>("FAL_KEY");
    if (!apiKey) {
      throw new ServiceUnavailableException(
        "FAL_KEY não configurada — use AI_3D_PROVIDER=mock em local/testes",
      );
    }

    const model =
      this.config.get<string>("FAL_HUNYUAN_MODEL") ??
      "fal-ai/hunyuan3d/v21";
    this.logger.warn(
      `FalHunyuanProvider chamado (variação ${input.variationIndex}, model=${model}) mas HTTP real ainda não implementado — use AI_3D_PROVIDER=mock`,
    );
    throw new ServiceUnavailableException(
      "Provedor fal.ai Hunyuan 3D ainda não implementado com chamadas HTTP — use AI_3D_PROVIDER=mock",
    );
  }
}
