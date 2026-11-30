import { Module } from "@nestjs/common";
import { ConfigModule, ConfigService } from "@nestjs/config";
import {
  EVOLUTION_CLIENT,
  type EvolutionClient,
} from "./evolution-client.interface";
import { EvolutionHttpClient } from "./evolution-http.client";
import { EvolutionMockClient } from "./evolution-mock.client";
import { WhatsappService } from "./whatsapp.service";

function resolveEvolutionBaseUrl(config: ConfigService): string {
  return (
    config.get<string>("EVOLUTION_API_URL") ??
    config.get<string>("EVOLUTION_SERVER_URL") ??
    "http://localhost:8080"
  );
}

export function createEvolutionClient(config: ConfigService): EvolutionClient {
  const useMock =
    (config.get<string>("EVOLUTION_USE_MOCK") ?? "true").toLowerCase() ===
      "true" ||
    !config.get<string>("EVOLUTION_API_KEY") ||
    !config.get<string>("EVOLUTION_INSTANCE");

  if (useMock) {
    return new EvolutionMockClient();
  }

  return new EvolutionHttpClient({
    baseUrl: resolveEvolutionBaseUrl(config),
    apiKey: config.get<string>("EVOLUTION_API_KEY")!,
    instance: config.get<string>("EVOLUTION_INSTANCE")!,
  });
}

@Module({
  imports: [ConfigModule],
  providers: [
    {
      provide: EVOLUTION_CLIENT,
      inject: [ConfigService],
      useFactory: createEvolutionClient,
    },
    WhatsappService,
  ],
  exports: [WhatsappService, EVOLUTION_CLIENT],
})
export class WhatsappModule {}
