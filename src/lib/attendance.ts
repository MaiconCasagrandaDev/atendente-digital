import { normalizeText } from "./text";

// Quanto tempo o robô fica quieto em cada estado, se ninguém fizer nada
export const WAITING_TIMEOUT_MS = 15 * 60_000; // cliente pediu atendente e ninguém assumiu
export const HUMAN_TIMEOUT_MS = 30 * 60_000; // depois da última resposta do atendente

// Textos fixos, montados pelo código (a IA não escreve estes)
export const HANDOFF_MESSAGE =
  "Certo! Já chamei um atendente, ele vai continuar a conversa com você por aqui. 😊\n\nÉ só aguardar um pouquinho.";
export const NOBODY_AVAILABLE_MESSAGE =
  "Nossos atendentes estão ocupados no momento. 😕\n\nPosso continuar te ajudando por aqui?";

// Regra da Meta: mensagem livre só até 24 horas depois da última mensagem do cliente
export const SERVICE_WINDOW_MS = 24 * 60 * 60_000;

export function isInsideServiceWindow(lastCustomerMessageAt: Date | null, now = new Date()) {
  return lastCustomerMessageAt !== null && now.getTime() - lastCustomerMessageAt.getTime() < SERVICE_WINDOW_MS;
}

type AttendanceState = {
  attendance: "BOT" | "WAITING" | "HUMAN";
  botResumesAt: Date | null;
};

// O que fazer com a mensagem do cliente:
// "bot" = robô responde; "paused" = robô fica quieto; "resume" = o tempo acabou, o robô volta
export function attendanceAction(state: AttendanceState, now = new Date()) {
  if (state.attendance === "BOT") return "bot" as const;
  if (state.botResumesAt && state.botResumesAt <= now) return "resume" as const;
  return "paused" as const;
}

const PEDIDO_DE_ATENDENTE = new RegExp(
  "^(oi |ola )?" +
    "((eu )?(quero|queria|gostaria de|preciso|posso|tem como|da pra|pode) )?" +
    "((falar|conversar) com|chamar|me passa (pra|para)|me transfere (pra|para)) " +
    "(um |uma |o |a |algum |alguma |alguem )?" +
    "(atendente|humano|pessoa|alguem|gerente|dono|responsavel|funcionario)( de verdade| real)?" +
    "( por favor| pf| pfv| pls)?$",
);

// "atendente", "quero falar com um atendente", "chamar o gerente por favor"...
// Só a mensagem inteira conta: "o atendente disse que..." vai para a IA.
export function isHumanRequest(text: string) {
  const limpo = normalizeText(text)
    .replace(/[^a-z\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (/^(atendente|humano|atendimento humano)( por favor| pf| pfv)?$/.test(limpo)) return true;
  return PEDIDO_DE_ATENDENTE.test(limpo);
}
