import { createHash } from "node:crypto";
import { Injectable } from "@nestjs/common";
import type {
  GenerateImageInput,
  GenerateImageResult,
  ImageProvider,
} from "./image-provider.interface";

/**
 * Provedor mock determinístico para testes/local.
 * Gera buffers PNG-like distintos por variação (aceitação: 3 imagens distintas).
 */
@Injectable()
export class MockImageProvider implements ImageProvider {
  readonly name = "mock";

  async generate(input: GenerateImageInput): Promise<GenerateImageResult> {
    const seed = createHash("sha256")
      .update(
        [
          input.prompt,
          input.referenceImageUrl,
          String(input.variationIndex),
          input.style,
        ].join("|"),
      )
      .digest();

    // Assinatura PNG + payload único por variação (buffers sempre distintos).
    const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
    const marker = Buffer.from(
      `mock-v${input.variationIndex}-${seed.subarray(0, 16).toString("hex")}`,
      "utf8",
    );
    const buffer = Buffer.concat([signature, seed, marker]);

    return {
      buffer,
      contentType: "image/png",
      provider: this.name,
      meta: {
        variationIndex: input.variationIndex,
        seedHex: seed.subarray(0, 8).toString("hex"),
        mock: true,
      },
    };
  }
}
