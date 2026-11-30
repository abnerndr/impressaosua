import { DynamicStructuredTool } from "@langchain/core/tools";
import { z } from "zod";
import type { Model3dProvider } from "./model3d-provider.interface";

/**
 * Tool LangChain plugável Image-to-3D — delega ao Model3dProvider ativo.
 */
export function createImageTo3dTool(provider: Model3dProvider) {
  return new DynamicStructuredTool({
    name: "generate_model_3d_from_image",
    description:
      "Converte uma imagem 2D aprovada em um modelo 3D (.glb) via provedor Image-to-3D configurável (Trellis, Hunyuan, Tripo, Replicate ou mock).",
    schema: z.object({
      imageUrl: z.string().url(),
      variationIndex: z.union([z.literal(1), z.literal(2)]),
      style: z.string().optional(),
    }),
    func: async (input) => {
      const result = await provider.generate({
        imageUrl: input.imageUrl,
        variationIndex: input.variationIndex,
        style: input.style,
      });
      return JSON.stringify({
        provider: result.provider,
        contentType: result.contentType,
        byteLength: result.buffer.length,
        volumeCm3Est: result.volumeCm3Est,
        costUsdEst: result.costUsdEst ?? null,
        stlUrl: result.stlUrl ?? null,
        meta: result.meta ?? {},
        glbBase64: result.buffer.toString("base64"),
      });
    },
  });
}
