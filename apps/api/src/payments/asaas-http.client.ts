import { Logger } from "@nestjs/common";
import type {
  AsaasClient,
  AsaasCreateChargeInput,
  AsaasCreateChargeResult,
} from "./asaas-client.interface";

export type AsaasHttpConfig = {
  baseUrl: string;
  apiKey: string;
};

/**
 * Adapter HTTP real para Asaas API v3.
 * Fluxo: cria/localiza cliente → POST /v3/payments (CREDIT_CARD) → invoiceUrl.
 * @see https://docs.asaas.com/docs/payments-via-credit-card
 */
export class AsaasHttpClient implements AsaasClient {
  private readonly logger = new Logger(AsaasHttpClient.name);

  constructor(private readonly config: AsaasHttpConfig) {}

  async createCreditCardCharge(
    input: AsaasCreateChargeInput,
  ): Promise<AsaasCreateChargeResult> {
    const customerId = await this.ensureCustomer(input);
    if (!customerId) {
      return { ok: false, error: "customer_create_failed" };
    }

    const dueDate = new Date();
    dueDate.setDate(dueDate.getDate() + 3);
    const dueDateStr = dueDate.toISOString().slice(0, 10);

    const body: Record<string, unknown> = {
      customer: customerId,
      billingType: "CREDIT_CARD",
      value: input.value,
      dueDate: dueDateStr,
      description: input.description.slice(0, 500),
      externalReference: input.externalReference,
    };

    if (input.successUrl) {
      body.callback = {
        successUrl: input.successUrl,
        autoRedirect: true,
      };
    }

    try {
      const response = await this.request("/v3/payments", body);
      if (!response.ok) {
        const text = await response.text().catch(() => "");
        this.logger.warn(
          `Asaas create payment falhou (${response.status}): ${text.slice(0, 200)}`,
        );
        return { ok: false, error: `http_${response.status}` };
      }

      const data = (await response.json()) as {
        id?: string;
        invoiceUrl?: string;
      };

      if (!data.id || !data.invoiceUrl) {
        return { ok: false, error: "missing_invoice_url" };
      }

      return {
        ok: true,
        externalId: data.id,
        paymentUrl: data.invoiceUrl,
      };
    } catch (error) {
      this.logger.warn(`Asaas create payment erro de rede: ${String(error)}`);
      return { ok: false, error: "network_error" };
    }
  }

  private async ensureCustomer(
    input: AsaasCreateChargeInput,
  ): Promise<string | null> {
    try {
      const createRes = await this.request("/v3/customers", {
        name: input.customerName,
        email: input.customerEmail,
        mobilePhone: input.customerWhatsapp
          ? digitsOnly(input.customerWhatsapp).slice(-11)
          : undefined,
        externalReference: input.externalReference,
      });

      if (createRes.ok) {
        const data = (await createRes.json()) as { id?: string };
        return data.id ?? null;
      }

      // Cliente já existente: tenta localizar por e-mail.
      const encoded = encodeURIComponent(input.customerEmail);
      const listRes = await this.request(
        `/v3/customers?email=${encoded}`,
        undefined,
        "GET",
      );
      if (!listRes.ok) {
        return null;
      }
      const list = (await listRes.json()) as {
        data?: Array<{ id?: string }>;
      };
      return list.data?.[0]?.id ?? null;
    } catch (error) {
      this.logger.warn(`Asaas ensureCustomer erro: ${String(error)}`);
      return null;
    }
  }

  private async request(
    path: string,
    body?: Record<string, unknown>,
    method: "GET" | "POST" = "POST",
  ): Promise<Response> {
    const url = `${this.config.baseUrl.replace(/\/$/, "")}${path}`;
    return fetch(url, {
      method,
      headers: {
        "Content-Type": "application/json",
        access_token: this.config.apiKey,
      },
      body: body ? JSON.stringify(body) : undefined,
    });
  }
}

function digitsOnly(value: string): string {
  return value.replace(/\D/g, "");
}
