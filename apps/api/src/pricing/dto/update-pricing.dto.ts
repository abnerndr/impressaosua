import {
  updatePricingSettingsSchema,
  type UpdatePricingSettings,
} from "@impressaosua/shared";

export class UpdatePricingDto {
  static zodSchema = updatePricingSettingsSchema;

  filamentCostPerGram?: UpdatePricingSettings["filamentCostPerGram"];
  printerHourCost?: UpdatePricingSettings["printerHourCost"];
  energyAndWearFactor?: UpdatePricingSettings["energyAndWearFactor"];
  profitMarginPct?: UpdatePricingSettings["profitMarginPct"];
  freeLoggedGenerationsLimit?: UpdatePricingSettings["freeLoggedGenerationsLimit"];
}
