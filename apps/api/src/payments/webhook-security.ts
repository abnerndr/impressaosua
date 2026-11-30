import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Chave pública documentada pela AbacatePay para HMAC do corpo do webhook.
 * @see https://docs.abacatepay.com/pages/notificacoes/seguranca
 */
export const ABACATEPAY_WEBHOOK_PUBLIC_KEY =
  "t9dXRhHHo3yDEj5pVDYz0frf7q6bMKyMRmxxCPIPp3RCplBfXRxqlC6ZpiWmOqj4L63qEaeUOtrCI8P0VMUgo6iIga2ri9ogaHFs0WIIywSMg0q7RmBfybe1E5XJcfC4IW3alNqym0tXoAKkzvfEjZxV6bE0oG2zJrNNYmUCKZyV0KZ3JS8Votf9EAWWYdiDkMkpbMdPggfh1EqHlVkMiTady6jOR3hyzGEHrIz2Ret0xHKMbiqkr9HS1JhNHDX9";

/** Comparação em tempo constante de strings UTF-8. */
export function safeEqualString(a: string, b: string): boolean {
  const A = Buffer.from(a, "utf8");
  const B = Buffer.from(b, "utf8");
  if (A.length !== B.length) {
    return false;
  }
  return timingSafeEqual(A, B);
}

/**
 * Valida o token do webhook Asaas (`asaas-access-token`).
 */
export function validateAsaasWebhookToken(
  receivedToken: string | undefined,
  expectedToken: string,
): boolean {
  if (!receivedToken || !expectedToken) {
    return false;
  }
  return safeEqualString(receivedToken, expectedToken);
}

/**
 * Valida o secret do webhook AbacatePay (header ou query).
 */
export function validateAbacateWebhookSecret(
  receivedSecret: string | undefined,
  expectedSecret: string,
): boolean {
  if (!receivedSecret || !expectedSecret) {
    return false;
  }
  return safeEqualString(receivedSecret, expectedSecret);
}

/**
 * Valida assinatura HMAC-SHA256 (base64) do corpo bruto AbacatePay.
 */
export function verifyAbacateWebhookSignature(
  rawBody: Buffer | string,
  signatureFromHeader: string | undefined,
  publicKey: string = ABACATEPAY_WEBHOOK_PUBLIC_KEY,
): boolean {
  if (!signatureFromHeader) {
    return false;
  }

  const expectedSig = createHmac("sha256", publicKey)
    .update(rawBody)
    .digest("base64");

  return safeEqualString(expectedSig, signatureFromHeader);
}
