import { Logger } from "@nestjs/common";
import type {
  EvolutionClient,
  SendTextInput,
  SendTextResult,
} from "./evolution-client.interface";

export type EvolutionHttpConfig = {
  baseUrl: string;
  apiKey: string;
  instance: string;
};

/**
 * Adapter HTTP real para Evolution API v2
 * POST /message/sendText/{instance} com header apikey.
 */
export class EvolutionHttpClient implements EvolutionClient {
  private readonly logger = new Logger(EvolutionHttpClient.name);

  constructor(private readonly config: EvolutionHttpConfig) {}

  async sendText(input: SendTextInput): Promise<SendTextResult> {
    const url = `${this.config.baseUrl.replace(/\/$/, "")}/message/sendText/${encodeURIComponent(this.config.instance)}`;

    try {
      const response = await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          apikey: this.config.apiKey,
        },
        body: JSON.stringify({
          number: input.number,
          text: input.text,
          linkPreview: true,
        }),
      });

      if (!response.ok) {
        const body = await response.text().catch(() => "");
        this.logger.warn(
          `Evolution sendText falhou (${response.status}): ${body.slice(0, 200)}`,
        );
        return {
          ok: false,
          error: `http_${response.status}`,
        };
      }

      const data = (await response.json().catch(() => ({}))) as {
        key?: { id?: string };
      };

      return {
        ok: true,
        messageId: data.key?.id,
      };
    } catch (error) {
      this.logger.warn(`Evolution sendText erro de rede: ${String(error)}`);
      return { ok: false, error: "network_error" };
    }
  }
}
