import { createHmac, randomBytes } from "node:crypto";

// Sessão do simulador: texto aleatório que o navegador gera e guarda
export const SESSION_PATTERN = /^[A-Za-z0-9_-]{32,64}$/;

// Sem SIMULATOR_SECRET, usa uma chave temporária: as conversas da demonstração
// "somem" do simulador quando o servidor reinicia (os pedidos continuam no banco)
let secret = process.env.SIMULATOR_SECRET;
if (!secret && process.env.WHATSAPP_MODE !== "live") {
  console.warn("SIMULATOR_SECRET não configurada: o simulador perde as conversas quando o servidor reinicia");
  secret = randomBytes(32).toString("hex");
}

// Telefone fictício da sessão (5599 00 + 7 dígitos), no mesmo formato de antes.
// Vem de um HMAC com a chave do servidor: sem a chave, não dá para escolher uma
// sessão que caia no telefone de outra pessoa e ler a conversa dela.
export function simulatorPhone(session: string, key = secret ?? "") {
  const digest = createHmac("sha256", key).update(session).digest();
  const number = digest.readUInt32BE(0) % 10_000_000;
  return "559900" + String(number).padStart(7, "0");
}
