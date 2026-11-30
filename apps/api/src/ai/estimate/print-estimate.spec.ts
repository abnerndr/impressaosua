import {
  EFFECTIVE_INFILL_FACTOR,
  PLA_DENSITY_G_PER_CM3,
  PRINT_RATE_CM3_PER_HOUR,
  aggregatePrintEstimates,
  estimateFromVolumeCm3,
} from "./print-estimate";

describe("print-estimate (T07)", () => {
  it("estima filamento e horas a partir do volume", () => {
    const volume = 48;
    const result = estimateFromVolumeCm3(volume);

    expect(result.volumeCm3).toBe(48);
    expect(result.filamentG).toBe(
      Math.round(
        volume * PLA_DENSITY_G_PER_CM3 * EFFECTIVE_INFILL_FACTOR * 100,
      ) / 100,
    );
    expect(result.printHours).toBe(
      Math.round((volume / PRINT_RATE_CM3_PER_HOUR) * 100) / 100,
    );
    expect(result.filamentG).toBeGreaterThan(0);
    expect(result.printHours).toBeGreaterThan(0);
  });

  it("agrega pela média dos volumes", () => {
    const agg = aggregatePrintEstimates([40, 60]);
    const expected = estimateFromVolumeCm3(50);

    expect(agg.volumeCm3).toBe(50);
    expect(agg.filamentG).toBe(expected.filamentG);
    expect(agg.printHours).toBe(expected.printHours);
  });

  it("trata lista vazia / volume inválido sem NaN", () => {
    expect(aggregatePrintEstimates([])).toEqual({
      volumeCm3: 0,
      filamentG: 0,
      printHours: 0,
    });
    expect(estimateFromVolumeCm3(Number.NaN).filamentG).toBe(0);
    expect(estimateFromVolumeCm3(-10).volumeCm3).toBe(0);
  });
});
