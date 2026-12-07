import { generateReply } from "./ai";
import { saveIncomingMessage, saveOutgoingMessage } from "./messages";
import { getOrder } from "./orders";
import { formatOrderReceipt } from "./receipt";
import { confirmFromSummary } from "./summary";
import { isPlainConfirmation } from "../lib/confirmation";
import { sendText, type IncomingMessage } from "./whatsapp";
import { isPlainGreeting, welcomeMessage } from "../lib/greeting";
import { describeHours, isStoreOpen } from "../lib/hours";
import { prisma } from "../lib/prisma";
import { HANDOFF_MESSAGE, isHumanRequest, NOBODY_AVAILABLE_MESSAGE } from "../lib/attendance";
import { checkAttendance, requestHuman } from "./attendance";

// Endereço público sem barra no fim, para o link não sair com "//cardapio"
const PUBLIC_URL = process.env.PUBLIC_URL?.replace(/\/+$/, "");

// Uma conversa parada há mais que isso recomeça com as boas-vindas
const CONVERSATION_GAP_MS = 2 * 60 * 60_000; // 2 horas

// Teve alguma outra mensagem nesta conversa nas últimas 2 horas?
async function hasRecentMessages(current: { id: number; customerId: number }) {
  const recent = await prisma.message.findFirst({
    where: {
      customerId: current.customerId,
      id: { not: current.id },
      createdAt: { gt: new Date(Date.now() - CONVERSATION_GAP_MS) },
    },
    select: { id: true },
  });
  return recent !== null;
}

// Envia uma mensagem ao cliente e salva no histórico
async function reply(customerId: number, phone: string, text: string) {
  const waMessageId = await sendText(phone, text);
  await saveOutgoingMessage(customerId, text, waMessageId);
}

// Resposta quando a IA falha; na demonstração, a cota esgotada vira um convite de contato
function fallbackReply(error: unknown) {
  const status = (error as { status?: number }).status;
  const message = String((error as { message?: unknown }).message ?? "");
  const quotaExceeded = status === 429 || message.includes("sem cota");

  const contact = process.env.CONTACT_WHATSAPP?.replace(/\D/g, "");
  const name = process.env.CONTACT_NAME || "a gente";

  if (quotaExceeded && contact) {
    return `A demonstração atingiu o limite de testes de hoje. 😅\n\nQuer ver um atendente assim funcionando no seu negócio? Fale com ${name} pelo WhatsApp: https://wa.me/${contact}`;
  }
  if (quotaExceeded) {
    return "Estamos com muitos atendimentos agora. Pode tentar de novo em alguns minutos?";
  }
  return "Desculpe, estou com uma instabilidade agora. Pode tentar de novo em instantes?";
}

// Recebe a mensagem do cliente, gera a resposta com a IA e envia
export async function handleIncomingMessage(message: IncomingMessage) {
  const saved = await saveIncomingMessage(message);
  if (!saved) {
    console.log(`Mensagem ${message.messageId} repetida, ignorada`);
    return [];
  }

  const replies: string[] = [];

  // Conversa com um atendente: a mensagem fica salva para o painel, e o robô não responde
  const attendance = await checkAttendance(saved.customerId);
  if (attendance.paused) {
    console.log(`Cliente ${saved.customerId} com atendente: o robô não responde`);
    return [];
  }
  // O cliente esperou e ninguém assumiu: avisa antes de o robô voltar a responder
  // (se ele está pedindo o atendente de novo, volta direto para a fila, sem o aviso)
  if (attendance.nobodyCame && !isHumanRequest(message.text)) replies.push(NOBODY_AVAILABLE_MESSAGE);

  let handled = false; // algum atalho já respondeu a mensagem

  try {
    // Atalho: "quero falar com um atendente" vai direto para a fila, sem chamar a IA
    // (funciona mesmo se a IA estiver fora do ar ou sem cota)
    if (isHumanRequest(message.text)) {
      await requestHuman(saved.customerId);
      replies.push(HANDOFF_MESSAGE);
      handled = true;
    }

    // Atalho: "sim" puro depois do resumo confirma sem chamar a IA (mesmas travas da ferramenta)
    if (!handled && isPlainConfirmation(message.text)) {
      const result = await confirmFromSummary(message.phone);
      if (result.ok) {
        replies.push("Pedido confirmado! ✅", formatOrderReceipt(result.order));
        handled = true;
      }
      // Se uma trava falhar (sem resumo, loja fechada...), segue para a IA normalmente
    }

    // Atalho: "oi" puro, começando a conversa, recebe as boas-vindas sem chamar a IA
    if (!handled && isPlainGreeting(message.text) && !(await hasRecentMessages(saved))) {
      handled = true;
      replies.push(
        welcomeMessage({
          storeName: process.env.STORE_NAME || "Minha Loja",
          menuUrl: PUBLIC_URL ? `${PUBLIC_URL}/cardapio` : undefined,
          open: isStoreOpen(),
          hours: describeHours(),
        }),
      );
    }

    if (!handled) {
      const { text, confirmedOrderId } = await generateReply(saved.customerId, message.phone);
      replies.push(text);

      // Pedido confirmado nesta resposta: o código monta o comprovante
      if (confirmedOrderId) {
        const order = await getOrder(confirmedOrderId);
        replies.push(formatOrderReceipt(order));
      }
    }
  } catch (error) {
    console.error("Erro na IA", error);
    replies.push(fallbackReply(error));
  }

  for (const text of replies) {
    await reply(saved.customerId, message.phone, text);
  }

  return replies;
}
