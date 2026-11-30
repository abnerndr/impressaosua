import { Module } from "@nestjs/common";
import { ConfigModule, ConfigService } from "@nestjs/config";
import {
  ABACATE_CLIENT,
  type AbacatePayClient,
} from "./abacate-client.interface";
import { AbacateHttpClient } from "./abacate-http.client";
import { AbacateMockClient } from "./abacate-mock.client";
import { ASAAS_CLIENT, type AsaasClient } from "./asaas-client.interface";
import { AsaasHttpClient } from "./asaas-http.client";
import { AsaasMockClient } from "./asaas-mock.client";
import { PaymentsController } from "./payments.controller";
import { PaymentsService } from "./payments.service";
import { WebhooksController } from "./webhooks.controller";

export function createAsaasClient(config: ConfigService): AsaasClient {
  const useMock =
    (config.get<string>("ASAAS_USE_MOCK") ?? "true").toLowerCase() ===
      "true" || !config.get<string>("ASAAS_API_KEY");

  if (useMock) {
    return new AsaasMockClient();
  }

  return new AsaasHttpClient({
    baseUrl:
      config.get<string>("ASAAS_API_URL") ??
      "https://sandbox.asaas.com/api",
    apiKey: config.get<string>("ASAAS_API_KEY")!,
  });
}

export function createAbacateClient(config: ConfigService): AbacatePayClient {
  const useMock =
    (config.get<string>("ABACATEPAY_USE_MOCK") ?? "true").toLowerCase() ===
      "true" || !config.get<string>("ABACATEPAY_API_KEY");

  if (useMock) {
    return new AbacateMockClient();
  }

  return new AbacateHttpClient({
    baseUrl:
      config.get<string>("ABACATEPAY_API_URL") ??
      "https://api.abacatepay.com",
    apiKey: config.get<string>("ABACATEPAY_API_KEY")!,
  });
}

@Module({
  imports: [ConfigModule],
  controllers: [PaymentsController, WebhooksController],
  providers: [
    {
      provide: ASAAS_CLIENT,
      inject: [ConfigService],
      useFactory: createAsaasClient,
    },
    {
      provide: ABACATE_CLIENT,
      inject: [ConfigService],
      useFactory: createAbacateClient,
    },
    PaymentsService,
  ],
  exports: [PaymentsService, ASAAS_CLIENT, ABACATE_CLIENT],
})
export class PaymentsModule {}
