import { Injectable, Logger, ServiceUnavailableException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import type {
  GenerateModel3dInput,
  GenerateModel3dResult,
  Model3dProvider,
} from "./model3d-provider.interface";

/**
 * Adapter fal.ai Trellis (Image-to-3D) — placeholder até configurar secrets.
 * Custo estimado: US$ 0,02 / geração.
 * Ref: https://fal.ai/models/fal-ai/trellis
 */
@Injectable()
export class FalTrellisProvider implements Model3dProvider {
  readonly name = "fal-trellis";
  private readonly logger = new Logger(FalTrellisProvider.name);

  constructor(private readonly config: ConfigService) {}

  async generate(input: GenerateModel3dInput): Promise<GenerateModel3dResult> {
    const apiKey = this.config.get<string>("FAL_KEY");
    if (!apiKey) {
      throw new ServiceUnavailableException(
        "FAL_KEY não configurada — use AI_3D_PROVIDER=mock em local/testes",
      );
    }

    const model =
      this.config.get<string>("FAL_TRELLIS_MODEL") ?? "fal-ai/trellis";
    this.logger.warn(
      `FalTrellisProvider chamado (variação ${input.variationIndex}, model=${model}) mas HTTP real ainda não implementado — use AI_3D_PROVIDER=mock`,
    );
    throw new ServiceUnavailableException(
      "Provedor fal.ai Trellis ainda não implementado com chamadas HTTP — use AI_3D_PROVIDER=mock",
    );
  }
}
