import type { Request, RequestHandler } from "express";

type RateLimitOptions = {
  windowMs: number;
  max: number;
  // De quem é a contagem; sem isso, conta por IP. Devolver undefined pula o limite.
  key?: (req: Request) => string | undefined;
  message?: string;
};

// Limita quantas requisições cada endereço IP (ou chave) faz numa janela de tempo
export function rateLimit({ windowMs, max, key, message }: RateLimitOptions): RequestHandler {
  const hits = new Map<string, { count: number; resetAt: number }>();

  return (req, res, next) => {
    const now = Date.now();

    // Limpeza ocasional, para o mapa não crescer para sempre
    if (hits.size > 5000) {
      for (const [k, entry] of hits) if (entry.resetAt < now) hits.delete(k);
    }

    const id = key ? key(req) : (req.ip ?? "desconhecido");
    if (id === undefined) {
      next();
      return;
    }

    const entry = hits.get(id);

    if (!entry || entry.resetAt < now) {
      hits.set(id, { count: 1, resetAt: now + windowMs });
      next();
      return;
    }

    if (entry.count >= max) {
      res.setHeader("Retry-After", Math.ceil((entry.resetAt - now) / 1000));
      res.status(429).json({ error: message ?? "Muitas consultas seguidas. Tente de novo em instantes." });
      return;
    }

    entry.count++;
    next();
  };
}
