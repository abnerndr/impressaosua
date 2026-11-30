import { Injectable, Logger, ServiceUnavailableException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import type {
  GenerateImageInput,
  GenerateImageResult,
  ImageProvider,
} from "./image-provider.interface";

/**
 * Adapter fal.ai (ex.: Flux image-to-image) — placeholder até configurar secrets.
 * Ative com AI_IMAGE_PROVIDER=fal e FAL_KEY preenchida.
 * Ref: https://fal.ai/
 */
@Injectable()
export class FalImageProvider implements ImageProvider {
  readonly name = "fal";
  private readonly logger = new Logger(FalImageProvider.name);

  constructor(private readonly config: ConfigService) {}

  async generate(input: GenerateImageInput): Promise<GenerateImageResult> {
    const apiKey = this.config.get<string>("FAL_KEY");
    if (!apiKey) {
      throw new ServiceUnavailableException(
        "FAL_KEY não configurada — use AI_IMAGE_PROVIDER=mock em local/testes",
      );
    }

    this.logger.warn(
      `FalImageProvider chamado (variação ${input.variationIndex}) mas HTTP real ainda não implementado — configure mock ou complete o adapter.`,
    );
    throw new ServiceUnavailableException(
      "Provedor fal.ai ainda não implementado com chamadas HTTP — use AI_IMAGE_PROVIDER=mock",
    );
  }
}
