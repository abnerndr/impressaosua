import { z } from "zod";

/** Estilos iniciais do estúdio "Crie sua Arte". */
export const artStyleSchema = z.enum([
  "toy_box",
  "vinyl_chibi",
  "realistic_miniature",
]);

export type ArtStyle = z.infer<typeof artStyleSchema>;

export const ART_STYLE_LABELS: Record<ArtStyle, string> = {
  toy_box: "Caixa de Brinquedo Colecionável",
  vinyl_chibi: "Boneco Cabeçudo Colecionável",
  realistic_miniature: "Miniatura 3D Fiel à Foto",
};
