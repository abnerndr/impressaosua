import { createCipheriv, createDecipheriv, createHash, randomBytes } from "crypto";

/** Deriva chave AES-256 a partir do segredo de env (qualquer string). */
export function deriveEncryptionKey(secret: string): Buffer {
  return createHash("sha256").update(secret).digest();
}

/** Criptografa texto (ex.: secret TOTP) em formato iv:tag:ciphertext (base64). */
export function encryptSecret(plaintext: string, encryptionKey: Buffer): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", encryptionKey, iv);
  const encrypted = Buffer.concat([
    cipher.update(plaintext, "utf8"),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();
  return `${iv.toString("base64")}:${tag.toString("base64")}:${encrypted.toString("base64")}`;
}

export function decryptSecret(payload: string, encryptionKey: Buffer): string {
  const [ivB64, tagB64, dataB64] = payload.split(":");
  if (!ivB64 || !tagB64 || !dataB64) {
    throw new Error("Payload criptografado inválido");
  }

  const decipher = createDecipheriv(
    "aes-256-gcm",
    encryptionKey,
    Buffer.from(ivB64, "base64"),
  );
  decipher.setAuthTag(Buffer.from(tagB64, "base64"));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(dataB64, "base64")),
    decipher.final(),
  ]);
  return decrypted.toString("utf8");
}
