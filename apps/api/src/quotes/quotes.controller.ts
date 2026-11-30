import { Body, Controller, Post } from "@nestjs/common";
import { ART_STYLE_LABELS } from "@impressaosua/shared";
import { CreateQuoteDto } from "./create-quote.dto";

@Controller("quotes")
export class QuotesController {
  @Post()
  create(@Body() body: CreateQuoteDto) {
    return {
      received: true,
      styleLabel: ART_STYLE_LABELS[body.style],
      customerName: body.customerName,
    };
  }
}
