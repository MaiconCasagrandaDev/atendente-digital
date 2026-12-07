import { Router } from "express";
import { z } from "zod";
import { parseId, validate } from "../lib/validate";
import { getConversation, humanReply, listAttendance, releaseToBot, takeOver } from "../services/attendance";

// Atendimento humano: todas as rotas exigem a chave de administrador (ver server.ts)
export const attendanceRouter = Router();

// O WhatsApp aceita até 4096 caracteres por mensagem
const replySchema = z.object({
  text: z
    .string({ error: "Escreva a mensagem" })
    .trim()
    .min(1, "Escreva a mensagem")
    .max(4096, "Mensagem longa demais (máximo de 4096 caracteres)"),
});

// Só o que o painel precisa saber do cliente
function publicCustomer(customer: {
  id: number;
  attendance: string;
  attendanceAt: Date | null;
  botResumesAt: Date | null;
}) {
  const { id, attendance, attendanceAt, botResumesAt } = customer;
  return { id, attendance, attendanceAt, botResumesAt };
}

// GET /attendance: conversas esperando um atendente ou em atendimento
attendanceRouter.get("/", async (_req, res) => {
  res.json(await listAttendance());
});

// GET /attendance/:customerId/messages?after=...: histórico da conversa
attendanceRouter.get("/:customerId/messages", async (req, res) => {
  const after = Number(req.query.after ?? 0);
  res.json(await getConversation(parseId(req.params.customerId), Number.isInteger(after) && after > 0 ? after : 0));
});

// POST /attendance/:customerId/take: o atendente assume a conversa
attendanceRouter.post("/:customerId/take", async (req, res) => {
  res.json(publicCustomer(await takeOver(parseId(req.params.customerId))));
});

// POST /attendance/:customerId/reply: o atendente responde o cliente
attendanceRouter.post("/:customerId/reply", async (req, res) => {
  const customerId = parseId(req.params.customerId);
  const { text } = validate(replySchema, req.body);
  res.status(201).json(await humanReply(customerId, text));
});

// POST /attendance/:customerId/release: devolve a conversa ao robô
attendanceRouter.post("/:customerId/release", async (req, res) => {
  res.json(publicCustomer(await releaseToBot(parseId(req.params.customerId))));
});
