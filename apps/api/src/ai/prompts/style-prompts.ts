import type { ArtStyle } from "@impressaosua/shared";

/**
 * Prompts calibrados (plano §4.2) — otimizados para impressão 3D.
 * Sem nomes/logotipos de marcas registradas.
 */

const VARIATION_SUFFIXES = [
  // 1 — clássica
  "Classic straight front presentation, balanced symmetrical framing, primary accessory set only.",
  // 2 — dinâmica compacta
  "Slightly more compact dynamic stance with weight shifted forward, tighter framing on the figure, print-safe proportions.",
  // 3 — acessórios extras
  "Same character with two additional small solid themed accessories beside the figure, still watertight and print-friendly.",
] as const;

const STYLE_TEMPLATES: Record<ArtStyle, string> = {
  toy_box:
    "Transform the person from the reference photo into a stylized 3D collectible action figure inside an open-front minimalist collector toy box, preserving facial features, hairstyle, and clothing palette, incorporating optional details: {user_optional_prompt}. Smooth matte vinyl toy finish, chunky print-friendly proportions, 2–3 small solid themed accessories neatly positioned beside the character. Solid neutral light-gray background, straight front view, even studio lighting, no text logos or brand marks, thick watertight geometry suitable for 3D printing.",
  vinyl_chibi:
    "Transform the person from the reference photo into a cute stylized chibi vinyl collectible figurine with an oversized rounded head, big glossy dark eyes, simplified charming facial features, small sturdy body, and thick stable legs standing on a solid circular pedestal base, incorporating optional details: {user_optional_prompt}. Preserve hairstyle, glasses/beard if present, and outfit colors. Matte PVC collectible finish, robust print-ready shapes without fragile floating parts, straight front full-body view, pure white background, shadowless studio lighting, no logos.",
  realistic_miniature:
    "Create a full-body 3D-printable resin miniature sculpture faithfully matching the person in the reference photo, preserving natural human proportions, facial likeness, hairstyle, and outfit folds, incorporating optional details: {user_optional_prompt}. Natural standing pose with feet firmly fused to a solid round base and arms close to the body for print durability. Clean matte clay/resin studio render, straight front view, pure white background, even soft lighting, watertight solid geometry optimized for 3D printing.",
};

export type BuiltVariationPrompt = {
  variationIndex: 1 | 2 | 3;
  prompt: string;
};

function injectOptionalPrompt(
  template: string,
  optionalPrompt?: string | null,
): string {
  const detail =
    optionalPrompt && optionalPrompt.trim().length > 0
      ? optionalPrompt.trim()
      : "none";
  return template.replaceAll("{user_optional_prompt}", detail);
}

/**
 * Monta 3 prompts distintos (pose/enquadramento/acessórios) a partir do estilo.
 */
export function buildVariationPrompts(
  style: ArtStyle,
  optionalPrompt?: string | null,
): BuiltVariationPrompt[] {
  const base = injectOptionalPrompt(STYLE_TEMPLATES[style], optionalPrompt);
  return VARIATION_SUFFIXES.map((suffix, i) => ({
    variationIndex: (i + 1) as 1 | 2 | 3,
    prompt: `${base} Variation focus: ${suffix}`,
  }));
}

export function getStyleTemplate(style: ArtStyle): string {
  return STYLE_TEMPLATES[style];
}
