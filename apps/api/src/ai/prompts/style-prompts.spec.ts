import { buildVariationPrompts, getStyleTemplate } from "./style-prompts";

describe("style-prompts (plano §4.2)", () => {
  it("gera exatamente 3 prompts distintos por estilo", () => {
    for (const style of [
      "toy_box",
      "vinyl_chibi",
      "realistic_miniature",
    ] as const) {
      const prompts = buildVariationPrompts(style, "red cape");
      expect(prompts).toHaveLength(3);
      expect(prompts.map((p) => p.variationIndex)).toEqual([1, 2, 3]);
      const texts = prompts.map((p) => p.prompt);
      expect(new Set(texts).size).toBe(3);
      for (const p of prompts) {
        expect(p.prompt).toContain("red cape");
        expect(p.prompt.toLowerCase()).not.toMatch(
          /disney|pixar|toy story|funko/i,
        );
      }
    }
  });

  it("injeta 'none' quando prompt opcional vazio", () => {
    const [first] = buildVariationPrompts("vinyl_chibi");
    expect(first?.prompt).toContain("none");
  });

  it("templates base existem para os 3 estilos", () => {
    expect(getStyleTemplate("toy_box")).toContain("collectible action figure");
    expect(getStyleTemplate("vinyl_chibi")).toContain("chibi vinyl");
    expect(getStyleTemplate("realistic_miniature")).toContain(
      "resin miniature",
    );
  });
});
