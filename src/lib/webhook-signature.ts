import { createHmac, timingSafeEqual } from "node:crypto";

// A Meta assina cada POST do webhook com o App Secret do app:
// header X-Hub-Signature-256 = "sha256=" + HMAC-SHA256(corpo exato da requisição)
export function isValidSignature(rawBody: Buffer, header: string | undefined, appSecret: string) {
  if (!header?.startsWith("sha256=")) return false;

  const received = Buffer.from(header.slice("sha256=".length), "hex");
  const expected = createHmac("sha256", appSecret).update(rawBody).digest();

  // Tamanhos diferentes = assinatura inválida (e o timingSafeEqual exige tamanhos iguais)
  return received.length === expected.length && timingSafeEqual(received, expected);
}
