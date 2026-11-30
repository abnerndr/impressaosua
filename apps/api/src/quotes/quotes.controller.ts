import { Body, Controller, Post } from "@nestjs/common";
import { ART_STYLE_LABELS } from "@impressaosua/shared";
import { CreateQuoteDto } from "./create-quote.dto";
import { QuotesService } from "./quotes.service";

@Controller("quotes")
export class QuotesController {
  constructor(private readonly quotes: QuotesService) {}

  @Post()
  async create(@Body() body: CreateQuoteDto) {
    const result = await this.quotes.create({
      customerName: body.customerName,
      whatsapp: body.whatsapp,
      style: body.style,
      optionalPrompt: body.optionalPrompt,
    });

    return {
      ...result,
      styleLabel: ART_STYLE_LABELS[body.style],
    };
  }
}
