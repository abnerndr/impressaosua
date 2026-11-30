import { createHash } from "node:crypto";
import { Injectable } from "@nestjs/common";
import type {
  GenerateModel3dInput,
  GenerateModel3dResult,
  Model3dProvider,
} from "./model3d-provider.interface";

/**
 * Provedor mock determinístico para testes/local.
 * Gera buffers `.glb`-like distintos por variação (aceitação: 2 modelos distintos).
 */
@Injectable()
export class MockModel3dProvider implements Model3dProvider {
  readonly name = "mock";

  async generate(input: GenerateModel3dInput): Promise<GenerateModel3dResult> {
    const seed = createHash("sha256")
      .update(
        [input.imageUrl, String(input.variationIndex), input.style ?? ""].join(
          "|",
        ),
      )
      .digest();

    // Magic glTF (GLB) + payload único por variação.
    const magic = Buffer.from([0x67, 0x6c, 0x54, 0x46]); // "glTF"
    const version = Buffer.alloc(4);
    version.writeUInt32LE(2, 0);
    const marker = Buffer.from(
      `mock-3d-v${input.variationIndex}-${seed.subarray(0, 16).toString("hex")}`,
      "utf8",
    );
    const length = Buffer.alloc(4);
    const body = Buffer.concat([magic, version, length, seed, marker]);
    length.writeUInt32LE(body.length, 0);
    const buffer = Buffer.concat([magic, version, length, seed, marker]);

    // Volumes distintos e realistas para figurinha (~40–55 cm³).
    const volumeCm3Est = 40 + input.variationIndex * 7.5;

    return {
      buffer,
      contentType: "model/gltf-binary",
      provider: `${this.name}-v${input.variationIndex}`,
      volumeCm3Est,
      costUsdEst: 0,
      stlUrl: null,
      meta: {
        variationIndex: input.variationIndex,
        seedHex: seed.subarray(0, 8).toString("hex"),
        mock: true,
      },
    };
  }
}
