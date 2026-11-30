import {
  Body,
  Controller,
  Headers,
  Post,
  Query,
  Req,
  type RawBodyRequest,
} from "@nestjs/common";
import type { Request } from "express";
import { PaymentsService } from "./payments.service";

@Controller("webhooks")
export class WebhooksController {
  constructor(private readonly payments: PaymentsService) {}

  /**
   * Webhook Asaas — valida header `asaas-access-token`.
   * Eventos tratados: PAYMENT_CONFIRMED, PAYMENT_RECEIVED.
   */
  @Post("asaas")
  async asaas(
    @Headers("asaas-access-token") accessToken: string | undefined,
    @Body() body: Record<string, unknown>,
  ) {
    return this.payments.handleAsaasWebhook(accessToken, body);
  }

  /**
   * Webhook AbacatePay — valida `X-Webhook-Secret` + `X-Webhook-Signature`.
   * Eventos tratados: transparent.completed (e checkout.completed).
   */
  @Post("abacatepay")
  async abacatepay(
    @Headers("x-webhook-secret") secretHeader: string | undefined,
    @Headers("x-webhook-signature") signatureHeader: string | undefined,
    @Query("webhookSecret") secretQuery: string | undefined,
    @Body() body: Record<string, unknown>,
    @Req() req: RawBodyRequest<Request>,
  ) {
    const rawBody =
      req.rawBody ??
      Buffer.from(JSON.stringify(body ?? {}), "utf8");

    return this.payments.handleAbacateWebhook({
      secretHeader,
      secretQuery,
      signatureHeader,
      rawBody,
      body,
    });
  }
}
