import { Logger } from "@nestjs/common";
import type {
  AbacateCreatePixInput,
  AbacateCreatePixResult,
  AbacatePayClient,
} from "./abacate-client.interface";

export type AbacateHttpConfig = {
  baseUrl: string;
  apiKey: string;
};

/**
 * Adapter HTTP real para AbacatePay v2 — checkout transparente Pix.
 * POST /v2/transparents/create com method: PIX.
 * @see https://docs.abacatepay.com/pages/transparents/create
 */
export class AbacateHttpClient implements AbacatePayClient {
  private readonly logger = new Logger(AbacateHttpClient.name);

  constructor(private readonly config: AbacateHttpConfig) {}

  async createPixCharge(
    input: AbacateCreatePixInput,
  ): Promise<AbacateCreatePixResult> {
    const amountCents = Math.round(input.valueReais * 100);
    if (amountCents < 100) {
      return { ok: false, error: "amount_below_minimum" };
    }

    const data: Record<string, unknown> = {
      amount: amountCents,
      description: input.description.slice(0, 140),
      externalId: input.externalId,
      expiresIn: 3600,
      metadata: input.metadata ?? {},
    };

    // Sem CPF do cliente no fluxo atual: não enviamos `customer`
    // (AbacatePay exige name+email+taxId+cellphone juntos).

    try {
      const url = `${this.config.baseUrl.replace(/\/$/, "")}/v2/transparents/create`;
      const response = await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${this.config.apiKey}`,
        },
        body: JSON.stringify({
          method: "PIX",
          data,
        }),
      });

      if (!response.ok) {
        const text = await response.text().catch(() => "");
        this.logger.warn(
          `AbacatePay create Pix falhou (${response.status}): ${text.slice(0, 200)}`,
        );
        return { ok: false, error: `http_${response.status}` };
      }

      const payload = (await response.json()) as {
        success?: boolean;
        error?: string | null;
        data?: {
          id?: string;
          brCode?: string;
          brCodeBase64?: string;
          receiptUrl?: string | null;
        };
      };

      if (!payload.data?.id || !payload.data.brCode) {
        return {
          ok: false,
          error: payload.error ?? "missing_pix_payload",
        };
      }

      return {
        ok: true,
        externalId: payload.data.id,
        pixQrCode: payload.data.brCode,
        pixQrCodeImage: payload.data.brCodeBase64,
        paymentUrl: payload.data.receiptUrl ?? undefined,
      };
    } catch (error) {
      this.logger.warn(`AbacatePay create Pix erro de rede: ${String(error)}`);
      return { ok: false, error: "network_error" };
    }
  }
}
