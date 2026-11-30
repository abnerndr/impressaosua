import { Injectable, Logger, ServiceUnavailableException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import type {
  GenerateImageInput,
  GenerateImageResult,
  ImageProvider,
} from "./image-provider.interface";

/**
 * Adapter Gemini / Imagen (Google AI Studio) — placeholder até configurar secrets.
 * Ative com AI_IMAGE_PROVIDER=gemini e GEMINI_API_KEY preenchida.
 * Ref: https://aistudio.google.com/docs/image-generation
 */
@Injectable()
export class GeminiImageProvider implements ImageProvider {
  readonly name = "gemini";
  private readonly logger = new Logger(GeminiImageProvider.name);

  constructor(private readonly config: ConfigService) {}

  async generate(input: GenerateImageInput): Promise<GenerateImageResult> {
    const apiKey = this.config.get<string>("GEMINI_API_KEY");
    if (!apiKey) {
      throw new ServiceUnavailableException(
        "GEMINI_API_KEY não configurada — use AI_IMAGE_PROVIDER=mock em local/testes",
      );
    }

    // Placeholder: integração real fica para quando o secret estiver disponível.
    // Mantém a Tool LangChain plugável sem acoplar a SDK específica ainda.
    this.logger.warn(
      `GeminiImageProvider chamado (variação ${input.variationIndex}) mas HTTP real ainda não implementado — configure mock ou complete o adapter.`,
    );
    throw new ServiceUnavailableException(
      "Provedor Gemini ainda não implementado com chamadas HTTP — use AI_IMAGE_PROVIDER=mock",
    );
  }
}
