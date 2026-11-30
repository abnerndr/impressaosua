import { describe, expect, it } from "vitest";
import { decryptSecret, deriveEncryptionKey, encryptSecret } from "./crypto.util";

describe("crypto.util", () => {
  it("criptografa e descriptografa secret TOTP", () => {
    const key = deriveEncryptionKey("test-secret-key");
    const plaintext = "JBSWY3DPEHPK3PXP";
    const encrypted = encryptSecret(plaintext, key);

    expect(encrypted).not.toContain(plaintext);
    expect(decryptSecret(encrypted, key)).toBe(plaintext);
  });

  it("falha com payload inválido", () => {
    const key = deriveEncryptionKey("test-secret-key");
    expect(() => decryptSecret("invalid", key)).toThrow();
  });
});
