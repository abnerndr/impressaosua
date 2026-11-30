import { DynamicStructuredTool } from "@langchain/core/tools";
import { z } from "zod";
import type { ImageProvider } from "./image-provider.interface";

/**
 * Tool LangChain plugável que delega ao ImageProvider ativo (mock/gemini/fal).
 */
export function createImageGenerationTool(provider: ImageProvider) {
  return new DynamicStructuredTool({
    name: "generate_stylized_2d_image",
    description:
      "Gera uma imagem 2D estilizada (image-to-image) a partir de foto de referência e prompt calibrado para impressão 3D.",
    schema: z.object({
      prompt: z.string().min(1),
      referenceImageUrl: z.string().url(),
      variationIndex: z.union([z.literal(1), z.literal(2), z.literal(3)]),
      style: z.string().min(1),
    }),
    func: async (input) => {
      const result = await provider.generate({
        prompt: input.prompt,
        referenceImageUrl: input.referenceImageUrl,
        variationIndex: input.variationIndex,
        style: input.style,
      });
      // Serializa metadados; o buffer volta pelo provider no serviço Nest
      // (a Tool é usada para orquestração/documentação LangChain).
      return JSON.stringify({
        provider: result.provider,
        contentType: result.contentType,
        byteLength: result.buffer.length,
        meta: result.meta ?? {},
        // Buffer em base64 para o caller que invoca a tool diretamente
        imageBase64: result.buffer.toString("base64"),
      });
    },
  });
}
