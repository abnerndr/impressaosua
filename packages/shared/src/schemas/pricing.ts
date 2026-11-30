import { z } from "zod";

export const pricingSettingsSchema = z.object({
  id: z.string().default("default"),
  filamentCostPerGram: z.number().positive().max(1_000),
  printerHourCost: z.number().positive().max(10_000),
  energyAndWearFactor: z.number().positive().max(10),
  profitMarginPct: z.number().min(0).max(500),
  freeLoggedGenerationsLimit: z.number().int().min(1).max(1_000),
  updatedAt: z.string().optional(),
});
export type PricingSettings = z.infer<typeof pricingSettingsSchema>;

export const updatePricingSettingsSchema = z.object({
  filamentCostPerGram: z.number().positive().max(1_000).optional(),
  printerHourCost: z.number().positive().max(10_000).optional(),
  energyAndWearFactor: z.number().positive().max(10).optional(),
  profitMarginPct: z.number().min(0).max(500).optional(),
  freeLoggedGenerationsLimit: z.number().int().min(1).max(1_000).optional(),
}).refine((data) => Object.keys(data).length > 0, {
  message: "Informe ao menos um campo para atualizar",
});
export type UpdatePricingSettings = z.infer<typeof updatePricingSettingsSchema>;

/** Formulário completo de precificação no backoffice. */
export const pricingSettingsFormSchema = z.object({
  filamentCostPerGram: z.number().positive().max(1_000),
  printerHourCost: z.number().positive().max(10_000),
  energyAndWearFactor: z.number().positive().max(10),
  profitMarginPct: z.number().min(0).max(500),
  freeLoggedGenerationsLimit: z.number().int().min(1).max(1_000),
});
export type PricingSettingsForm = z.infer<typeof pricingSettingsFormSchema>;
