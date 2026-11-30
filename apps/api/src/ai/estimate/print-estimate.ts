/**
 * Estimativa inicial de filamento (g) e tempo de impressão (h)
 * a partir do volume do modelo (cm³).
 *
 * Heurísticas conservadoras para PLA/FDM em figurinhas colecionáveis.
 * Valores finais são editáveis no Backoffice (T13).
 */

/** Densidade típica do PLA (g/cm³). */
export const PLA_DENSITY_G_PER_CM3 = 1.24;

/**
 * Fator de preenchimento efetivo (infill + paredes).
 * Figurinhas robustas ~35–45% de volume sólido equivalente.
 */
export const EFFECTIVE_INFILL_FACTOR = 0.4;

/** Taxa média de extrusão para peças detalhadas (cm³/h). */
export const PRINT_RATE_CM3_PER_HOUR = 12;

export type PrintEstimate = {
  volumeCm3: number;
  filamentG: number;
  printHours: number;
};

/**
 * Converte volume (cm³) em filamento (g) e horas de impressão.
 */
export function estimateFromVolumeCm3(volumeCm3: number): PrintEstimate {
  const volume = Math.max(0, Number.isFinite(volumeCm3) ? volumeCm3 : 0);
  const filamentG =
    Math.round(volume * PLA_DENSITY_G_PER_CM3 * EFFECTIVE_INFILL_FACTOR * 100) /
    100;
  const printHours =
    Math.round((volume / PRINT_RATE_CM3_PER_HOUR) * 100) / 100;
  return {
    volumeCm3: Math.round(volume * 10000) / 10000,
    filamentG,
    printHours,
  };
}

/**
 * Agrega estimativas de N modelos (média de volume → filamento/tempo).
 */
export function aggregatePrintEstimates(
  volumesCm3: number[],
): PrintEstimate {
  if (volumesCm3.length === 0) {
    return estimateFromVolumeCm3(0);
  }
  const avg =
    volumesCm3.reduce((sum, v) => sum + v, 0) / volumesCm3.length;
  return estimateFromVolumeCm3(avg);
}
