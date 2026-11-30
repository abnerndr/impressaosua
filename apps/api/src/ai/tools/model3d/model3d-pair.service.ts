import { Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { ART_MODEL_VARIATION_COUNT } from "@impressaosua/shared";
import { createImageTo3dTool } from "./image-to-3d.tool";
import { FalHunyuanProvider } from "./fal-hunyuan.provider";
import { FalTrellisProvider } from "./fal-trellis.provider";
import type {
  GenerateModel3dResult,
  Model3dProvider,
} from "./model3d-provider.interface";
import { MockModel3dProvider } from "./mock-model3d.provider";
import { ReplicateHunyuanProvider } from "./replicate-hunyuan.provider";
import { Tripo3dProvider } from "./tripo3d.provider";

export type Model3dSlot = "A" | "B";

/**
 * Orquestra o par padrão Modelo A + Modelo B (plano §4.1):
 * - padrão econômico: fal.ai Trellis + fal.ai Hunyuan 3D 2.1
 * - local/CI: mock + mock
 * - adapters opcionais: Tripo3D / Replicate
 *
 * `AI_3D_PROVIDER=mock|fal` escolhe o par.
 * Overrides por slot: `AI_3D_PROVIDER_A` / `AI_3D_PROVIDER_B`
 * (`mock` | `fal-trellis` | `fal-hunyuan` | `tripo` | `replicate-hunyuan`).
 */
@Injectable()
export class Model3dPairService {
  private readonly providerA: Model3dProvider;
  private readonly providerB: Model3dProvider;

  constructor(
    private readonly config: ConfigService,
    private readonly mock: MockModel3dProvider,
    private readonly falTrellis: FalTrellisProvider,
    private readonly falHunyuan: FalHunyuanProvider,
    private readonly tripo: Tripo3dProvider,
    private readonly replicate: ReplicateHunyuanProvider,
  ) {
    const pair = this.resolvePair();
    this.providerA = pair.a;
    this.providerB = pair.b;
  }

  getProviderNames(): { a: string; b: string } {
    return { a: this.providerA.name, b: this.providerB.name };
  }

  getImageTo3dTool(slot: Model3dSlot = "A") {
    return createImageTo3dTool(
      slot === "A" ? this.providerA : this.providerB,
    );
  }

  /**
   * Gera exatamente 2 modelos 3D a partir da mesma imagem aprovada.
   * Não consome cota — responsabilidade do caller (T07: falhas ≠ cota).
   */
  async generatePair(params: {
    imageUrl: string;
    style?: string;
  }): Promise<
    Array<{ variationIndex: 1 | 2; result: GenerateModel3dResult }>
  > {
    const specs: Array<{
      variationIndex: 1 | 2;
      provider: Model3dProvider;
    }> = [
      { variationIndex: 1, provider: this.providerA },
      { variationIndex: 2, provider: this.providerB },
    ];

    if (specs.length !== ART_MODEL_VARIATION_COUNT) {
      throw new Error(
        `Esperado ${ART_MODEL_VARIATION_COUNT} provedores no par 3D`,
      );
    }

    const out: Array<{
      variationIndex: 1 | 2;
      result: GenerateModel3dResult;
    }> = [];

    for (const spec of specs) {
      const result = await spec.provider.generate({
        imageUrl: params.imageUrl,
        variationIndex: spec.variationIndex,
        style: params.style,
      });
      out.push({ variationIndex: spec.variationIndex, result });
    }

    return out;
  }

  private resolvePair(): { a: Model3dProvider; b: Model3dProvider } {
    const mode = (
      this.config.get<string>("AI_3D_PROVIDER") ?? "mock"
    ).toLowerCase();

    const defaultA = mode === "fal" ? "fal-trellis" : "mock";
    const defaultB = mode === "fal" ? "fal-hunyuan" : "mock";

    const nameA = (
      this.config.get<string>("AI_3D_PROVIDER_A") ?? defaultA
    ).toLowerCase();
    const nameB = (
      this.config.get<string>("AI_3D_PROVIDER_B") ?? defaultB
    ).toLowerCase();

    return {
      a: this.resolveByName(nameA),
      b: this.resolveByName(nameB),
    };
  }

  private resolveByName(name: string): Model3dProvider {
    switch (name) {
      case "fal-trellis":
      case "trellis":
        return this.falTrellis;
      case "fal-hunyuan":
      case "hunyuan":
        return this.falHunyuan;
      case "tripo":
      case "tripo3d":
        return this.tripo;
      case "replicate":
      case "replicate-hunyuan":
        return this.replicate;
      case "mock":
      default:
        return this.mock;
    }
  }
}
