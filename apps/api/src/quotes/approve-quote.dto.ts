import { approveQuoteSchema, type ApproveQuote } from "@impressaosua/shared";

export class ApproveQuoteDto {
  static zodSchema = approveQuoteSchema;

  finalPrice!: ApproveQuote["finalPrice"];
  estimatedFilamentG?: ApproveQuote["estimatedFilamentG"];
  estimatedPrintHours?: ApproveQuote["estimatedPrintHours"];
}
