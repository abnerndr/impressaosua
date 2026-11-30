import type {
  AsaasClient,
  AsaasCreateChargeInput,
  AsaasCreateChargeResult,
} from "./asaas-client.interface";

/**
 * Stub em memória para testes e ambientes sem Asaas configurada.
 */
export class AsaasMockClient implements AsaasClient {
  readonly charges: AsaasCreateChargeInput[] = [];
  failNext = false;

  async createCreditCardCharge(
    input: AsaasCreateChargeInput,
  ): Promise<AsaasCreateChargeResult> {
    if (this.failNext) {
      this.failNext = false;
      return { ok: false, error: "mock_forced_failure" };
    }

    this.charges.push(input);
    const externalId = `pay_mock_${this.charges.length}`;
    return {
      ok: true,
      externalId,
      paymentUrl: `https://sandbox.asaas.com/i/${externalId}`,
    };
  }

  clear() {
    this.charges.length = 0;
  }
}
