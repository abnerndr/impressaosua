import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  ABACATEPAY_WEBHOOK_PUBLIC_KEY,
  validateAbacateWebhookSecret,
  validateAsaasWebhookToken,
  verifyAbacateWebhookSignature,
} from "./webhook-security";

describe("webhook-security", () => {
  it("valida token Asaas com comparação segura", () => {
    expect(
      validateAsaasWebhookToken("token-secreto-32chars-minimo!!!!", "token-secreto-32chars-minimo!!!!"),
    ).toBe(true);
    expect(
      validateAsaasWebhookToken("errado", "token-secreto-32chars-minimo!!!!"),
    ).toBe(false);
    expect(validateAsaasWebhookToken(undefined, "x")).toBe(false);
    expect(validateAsaasWebhookToken("x", "")).toBe(false);
  });

  it("valida secret AbacatePay", () => {
    const secret = "f72179170ec5a0c845c0fcd18457e241006d09363b2d2a7d296d7bffbcd027c4";
    expect(validateAbacateWebhookSecret(secret, secret)).toBe(true);
    expect(validateAbacateWebhookSecret("outra", secret)).toBe(false);
  });

  it("valida assinatura HMAC-SHA256 AbacatePay sobre o corpo bruto", () => {
    const rawBody = Buffer.from(
      JSON.stringify({
        id: "log_test",
        event: "transparent.completed",
        apiVersion: 2,
        data: {},
      }),
      "utf8",
    );

    const signature = createHmac("sha256", ABACATEPAY_WEBHOOK_PUBLIC_KEY)
      .update(rawBody)
      .digest("base64");

    expect(verifyAbacateWebhookSignature(rawBody, signature)).toBe(true);
    expect(verifyAbacateWebhookSignature(rawBody, "assinatura-falsa")).toBe(
      false,
    );
    expect(verifyAbacateWebhookSignature(rawBody, undefined)).toBe(false);
  });
});
