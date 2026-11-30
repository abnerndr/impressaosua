/**
 * Adapter plugável Image-to-3D.
 * LangChain Tools envolvem esta interface; troca de provedor = novo adapter.
 */
export type GenerateModel3dInput = {
  /** URL da imagem 2D aprovada. */
  imageUrl: string;
  /** Índice da variação 1..2 (Modelo A / Modelo B). */
  variationIndex: 1 | 2;
  /** Metadado opcional (estilo do projeto). */
  style?: string;
};

export type GenerateModel3dResult = {
  /** Bytes do arquivo `.glb`. */
  buffer: Buffer;
  contentType: string;
  /** Identificador do provedor (mock | fal-trellis | fal-hunyuan | tripo | replicate-hunyuan). */
  provider: string;
  /** Volume estimado (cm³) quando o provedor/heurística informar. */
  volumeCm3Est: number;
  /** Custo estimado USD da geração (quando conhecido). */
  costUsdEst?: number;
  /** URL STL opcional (Tripo/Meshy). */
  stlUrl?: string | null;
  meta?: Record<string, unknown>;
};

export interface Model3dProvider {
  readonly name: string;
  generate(input: GenerateModel3dInput): Promise<GenerateModel3dResult>;
}
