import { Body, Controller, Get, Param, Post } from "@nestjs/common";
import { CreateChargeDto } from "./create-charge.dto";
import { PaymentsService } from "./payments.service";

@Controller("payments")
export class PaymentsController {
  constructor(private readonly payments: PaymentsService) {}

  /**
   * Dados públicos da página de pagamento.
   * Não expõe filamento nem tempo de impressão.
   */
  @Get(":token")
  async getByToken(@Param("token") token: string) {
    return this.payments.getByToken(token);
  }

  /** Gera cobrança Pix (AbacatePay) ou Cartão (Asaas). */
  @Post(":token/charge")
  async createCharge(
    @Param("token") token: string,
    @Body() body: CreateChargeDto,
  ) {
    return this.payments.createCharge(token, body.method);
  }
}
