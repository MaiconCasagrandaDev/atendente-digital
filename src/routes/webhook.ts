import { Router } from "express";
import { webhookSchema } from "../schemas/webhook";
import { extractTextMessages } from "../services/whatsapp";
import { handleIncomingMessage } from "../services/bot";

export const webhookRouter = Router();

// GET /webhook: a Meta chama uma vez para confirmar que o servidor é seu
webhookRouter.get("/", (req, res) => {
  const mode = req.query["hub.mode"];
  const token = req.query["hub.verify_token"];
  const challenge = req.query["hub.challenge"];
  const expected = process.env.WHATSAPP_VERIFY_TOKEN;

  // Sem token configurado, ninguém passa (antes, "undefined === undefined" passava)
  if (expected && mode === "subscribe" && token === expected && typeof challenge === "string") {
    console.log("Webhook verificado pela Meta");
    // Texto puro: o challenge volta como veio, e não pode virar HTML na página
    res.status(200).type("text/plain").send(challenge);
    return;
  }

  res.sendStatus(403);
});

// POST /webhook: cada mensagem recebida chega aqui
webhookRouter.post("/", async (req, res) => {
  // Responde rápido: se demorar, a Meta reenvia o mesmo evento
  res.sendStatus(200);

  const result = webhookSchema.safeParse(req.body);
  if (!result.success) {
    console.warn("Webhook com formato inesperado, ignorado");
    return;
  }

  for (const message of extractTextMessages(result.data)) {
    try {
      await handleIncomingMessage(message);
    } catch (error) {
      // A resposta já foi enviada, então o erro só pode ser registrado
      console.error("Erro ao processar mensagem", error);
    }
  }
});
