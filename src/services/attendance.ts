import { prisma } from "../lib/prisma";
import { AppError } from "../lib/errors";
import {
  attendanceAction,
  HUMAN_TIMEOUT_MS,
  isInsideServiceWindow,
  WAITING_TIMEOUT_MS,
} from "../lib/attendance";
import { saveOutgoingMessage } from "./messages";
import { sendText } from "./whatsapp";

// Mensagem como o painel recebe (sem o id da Meta)
const messageFields = { id: true, text: true, direction: true, sentByHuman: true, createdAt: true } as const;

async function findCustomer(customerId: number) {
  const customer = await prisma.customer.findUnique({ where: { id: customerId } });
  if (!customer) throw new AppError(404, "Cliente não encontrado");
  return customer;
}

// Conversas na fila (WAITING) e em atendimento (HUMAN), quem chegou primeiro antes.
// As de prazo vencido ficam de fora: para elas, o robô já voltou (o banco só é
// atualizado na próxima mensagem do cliente, mas o painel não deve mostrá-las).
export async function listAttendance(now = new Date()) {
  const customers = await prisma.customer.findMany({
    where: {
      attendance: { in: ["WAITING", "HUMAN"] },
      OR: [{ botResumesAt: null }, { botResumesAt: { gt: now } }],
    },
    orderBy: { attendanceAt: "asc" },
    select: {
      id: true,
      phone: true,
      name: true,
      attendance: true,
      attendanceAt: true,
      botResumesAt: true,
      messages: { orderBy: { id: "desc" }, take: 1, select: messageFields },
    },
  });
  return customers.map(({ messages, ...customer }) => ({ ...customer, lastMessage: messages[0] ?? null }));
}

// Histórico da conversa: as últimas 50 ou, com "after", só as que vieram depois desse id
export async function getConversation(customerId: number, after = 0) {
  const customer = await findCustomer(customerId);
  const messages =
    after > 0
      ? await prisma.message.findMany({
          where: { customerId, id: { gt: after } },
          orderBy: { id: "asc" },
          select: messageFields,
        })
      : (
          await prisma.message.findMany({
            where: { customerId },
            orderBy: { id: "desc" },
            take: 50,
            select: messageFields,
          })
        ).reverse();

  const { id, phone, name, attendance, attendanceAt, botResumesAt } = customer;
  return { customer: { id, phone, name, attendance, attendanceAt, botResumesAt }, messages };
}

// O atendente assume: o robô fica quieto por 30 minutos (renovados a cada resposta)
export async function takeOver(customerId: number, now = new Date()) {
  const customer = await findCustomer(customerId);
  return prisma.customer.update({
    where: { id: customerId },
    data: {
      attendance: "HUMAN",
      // Quem já estava sendo atendido mantém a hora de chegada na fila
      attendanceAt: customer.attendance === "BOT" ? now : (customer.attendanceAt ?? now),
      botResumesAt: new Date(now.getTime() + HUMAN_TIMEOUT_MS),
    },
  });
}

// Resposta do atendente: assume a conversa (se ainda não assumiu) e envia ao cliente
export async function humanReply(customerId: number, text: string, now = new Date()) {
  const customer = await findCustomer(customerId);

  const lastInbound = await prisma.message.findFirst({
    where: { customerId, direction: "INBOUND" },
    orderBy: { id: "desc" },
    select: { createdAt: true },
  });
  if (!isInsideServiceWindow(lastInbound?.createdAt ?? null, now)) {
    throw new AppError(
      409,
      "O cliente não manda mensagem há mais de 24 horas. Pelas regras do WhatsApp, só dá para responder depois que ele escrever de novo.",
    );
  }

  // Primeiro silencia o robô, depois envia: assim ele não responde no meio
  await takeOver(customerId, now);

  let waMessageId: string;
  try {
    waMessageId = await sendText(customer.phone, text);
  } catch (error) {
    console.error(`Erro ao enviar a resposta do atendente para o cliente ${customerId}`, error);
    throw new AppError(502, "Não foi possível enviar pelo WhatsApp agora. Tente de novo.");
  }

  const message = await saveOutgoingMessage(customerId, text, waMessageId, true);
  return {
    id: message.id,
    text: message.text,
    direction: message.direction,
    sentByHuman: message.sentByHuman,
    createdAt: message.createdAt,
  };
}

// Devolve a conversa ao robô
export async function releaseToBot(customerId: number) {
  await findCustomer(customerId);
  return prisma.customer.update({
    where: { id: customerId },
    data: { attendance: "BOT", attendanceAt: null, botResumesAt: null },
  });
}

// Coloca a conversa na fila do atendente. Só muda se o robô estiver atendendo:
// se o cliente já estiver esperando ou com um atendente, deixa como está.
export async function requestHuman(customerId: number, now = new Date()) {
  const result = await prisma.customer.updateMany({
    where: { id: customerId, attendance: "BOT" },
    data: {
      attendance: "WAITING",
      attendanceAt: now,
      botResumesAt: new Date(now.getTime() + WAITING_TIMEOUT_MS),
    },
  });
  return result.count === 1;
}

// Confere quem responde esta conversa agora. Se o tempo do atendimento humano
// acabou, devolve a conversa ao robô. "nobodyCame": o cliente esperou e ninguém assumiu.
export async function checkAttendance(customerId: number, now = new Date()) {
  const customer = await prisma.customer.findUniqueOrThrow({
    where: { id: customerId },
    select: { attendance: true, botResumesAt: true },
  });

  const action = attendanceAction(customer, now);
  if (action === "bot") return { paused: false, nobodyCame: false };
  if (action === "paused") return { paused: true, nobodyCame: false };

  // Só uma mensagem "ganha" a volta (se chegarem duas juntas, o aviso sai uma vez)
  const result = await prisma.customer.updateMany({
    where: { id: customerId, attendance: customer.attendance, botResumesAt: { lte: now } },
    data: { attendance: "BOT", attendanceAt: null, botResumesAt: null },
  });
  return { paused: false, nobodyCame: result.count === 1 && customer.attendance === "WAITING" };
}
