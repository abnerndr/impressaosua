/**
 * Adapter plugável de Image-to-Image / text-to-image.
 * LangChain Tools envolvem esta interface; troca de provedor = novo adapter.
 */
export const IMAGE_PROVIDER = Symbol("IMAGE_PROVIDER");

export type GenerateImageInput = {
  /** Prompt calibrado completo. */
  prompt: string;
  /** URL da foto de referência (image-to-image quando o provedor suportar). */
  referenceImageUrl: string;
  /** Índice da variação 1..3 (útil para seed/determinismo no mock). */
  variationIndex: 1 | 2 | 3;
  /** Estilo do projeto (metadado; o prompt já está calibrado). */
  style: string;
};

export type GenerateImageResult = {
  /** Bytes da imagem gerada (PNG/JPEG/WebP). */
  buffer: Buffer;
  contentType: string;
  /** Identificador do provedor (mock | gemini | fal). */
  provider: string;
  /** Metadado opcional (modelo, seed, custo estimado). */
  meta?: Record<string, unknown>;
};

export interface ImageProvider {
  readonly name: string;
  generate(input: GenerateImageInput): Promise<GenerateImageResult>;
}
