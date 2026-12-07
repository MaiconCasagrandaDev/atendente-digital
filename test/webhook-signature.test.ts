import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import { isValidSignature } from "../src/lib/webhook-signature";

const secret = "segredo-do-app";
const body = Buffer.from('{"object":"whatsapp_business_account","entry":[]}');
const assinar = (corpo: Buffer, chave = secret) =>
  "sha256=" + createHmac("sha256", chave).update(corpo).digest("hex");

describe("isValidSignature", () => {
  it("aceita a assinatura feita com o App Secret", () => {
    expect(isValidSignature(body, assinar(body), secret)).toBe(true);
  });

  it("recusa assinatura feita com outra chave", () => {
    expect(isValidSignature(body, assinar(body, "outra"), secret)).toBe(false);
  });

  it("recusa quando o corpo foi alterado", () => {
    const alterado = Buffer.from(body.toString().replace("[]", "[{}]"));
    expect(isValidSignature(alterado, assinar(body), secret)).toBe(false);
  });

  it("recusa sem header, sem o prefixo sha256= ou com lixo", () => {
    expect(isValidSignature(body, undefined, secret)).toBe(false);
    expect(isValidSignature(body, assinar(body).slice(7), secret)).toBe(false);
    expect(isValidSignature(body, "sha256=abc", secret)).toBe(false);
    expect(isValidSignature(body, "sha256=zz", secret)).toBe(false);
  });
});
