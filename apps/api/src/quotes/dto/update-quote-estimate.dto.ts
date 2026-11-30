import {
  updateQuoteEstimateSchema,
  type UpdateQuoteEstimate,
} from "@impressaosua/shared";

export class UpdateQuoteEstimateDto {
  static zodSchema = updateQuoteEstimateSchema;

  estimatedFilamentG?: UpdateQuoteEstimate["estimatedFilamentG"];
  estimatedPrintHours?: UpdateQuoteEstimate["estimatedPrintHours"];
  finalPrice?: UpdateQuoteEstimate["finalPrice"];
}
