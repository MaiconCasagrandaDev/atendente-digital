import { prisma } from "../lib/prisma";
import { attendanceAction, WAITING_TIMEOUT_MS } from "../lib/attendance";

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
