import { Injectable, Logger, ServiceUnavailableException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import type {
  GenerateModel3dInput,
  GenerateModel3dResult,
  Model3dProvider,
} from "./model3d-provider.interface";

/**
 * Adapter opcional Tripo3D (Image-to-3D + export STL/3MF).
 * Placeholder até configurar secrets.
 * Ref: https://www.tripo3d.ai/
 */
@Injectable()
export class Tripo3dProvider implements Model3dProvider {
  readonly name = "tripo";
  private readonly logger = new Logger(Tripo3dProvider.name);

  constructor(private readonly config: ConfigService) {}

  async generate(input: GenerateModel3dInput): Promise<GenerateModel3dResult> {
    const apiKey = this.config.get<string>("TRIPO3D_API_KEY");
    if (!apiKey) {
      throw new ServiceUnavailableException(
        "TRIPO3D_API_KEY não configurada — use AI_3D_PROVIDER=mock em local/testes",
      );
    }

    this.logger.warn(
      `Tripo3dProvider chamado (variação ${input.variationIndex}) mas HTTP real ainda não implementado — use AI_3D_PROVIDER=mock`,
    );
    throw new ServiceUnavailableException(
      "Provedor Tripo3D ainda não implementado com chamadas HTTP — use AI_3D_PROVIDER=mock",
    );
  }
}
