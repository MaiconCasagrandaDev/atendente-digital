import { Router } from "express";
import { webhookSchema } from "../schemas/webhook";
import { extractTextMessages } from "../services/whatsapp";
import { handleIncomingMessage } from "../services/bot";
import { isValidSignature } from "../lib/webhook-signature";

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
  // Só aceita o que a Meta assinou. Sem o App Secret: no modo "live" recusa tudo;
  // fora dele aceita, para dar para testar com curl (ex.: test/webhook-texto.json)
  const appSecret = process.env.WHATSAPP_APP_SECRET;
  if (appSecret) {
    const rawBody = (req as typeof req & { rawBody?: Buffer }).rawBody;
    if (!rawBody || !isValidSignature(rawBody, req.header("x-hub-signature-256"), appSecret)) {
      console.warn("Webhook com assinatura inválida, recusado");
      res.sendStatus(401);
      return;
    }
  } else if (process.env.WHATSAPP_MODE === "live") {
    console.error("WHATSAPP_APP_SECRET não configurada: webhook recusado no modo live");
    res.sendStatus(503);
    return;
  }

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
