import type { NextFunction, Request, Response } from "express";
import { createHash, timingSafeEqual } from "node:crypto";
import { AppError } from "./errors";

// Tentativas com a chave errada: depois de MAX_FAILURES, o IP espera BLOCK_MS
const MAX_FAILURES = 10;
const BLOCK_MS = 15 * 60_000;
const failures = new Map<string, { count: number; resetAt: number }>();

const sha256 = (text: string) => createHash("sha256").update(text).digest();

// Libera a rota só para quem mandar a chave certa no header x-admin-key
// (genérico, para não mudar o tipo de req.params nas rotas que o usam)
export function requireAdmin<P>(req: Request<P>, _res: Response, next: NextFunction) {
  const expected = process.env.ADMIN_API_KEY;
  if (!expected) {
    throw new AppError(503, "ADMIN_API_KEY não configurada no servidor");
  }

  const ip = req.ip ?? "desconhecido";
  const now = Date.now();
  let entry = failures.get(ip);
  if (entry && entry.resetAt < now) {
    failures.delete(ip);
    entry = undefined;
  }

  // Bloqueado: nem confere a chave, para não dar para continuar tentando
  if (entry && entry.count >= MAX_FAILURES) {
    throw new AppError(429, "Muitas tentativas com a chave errada. Tente de novo mais tarde.");
  }

  // Compara os hashes em tempo constante: não dá pistas da chave nem do tamanho dela
  const received = req.header("x-admin-key") ?? "";
  if (!timingSafeEqual(sha256(received), sha256(expected))) {
    if (failures.size > 5000) {
      for (const [key, value] of failures) if (value.resetAt < now) failures.delete(key);
    }
    if (entry) entry.count++;
    else failures.set(ip, { count: 1, resetAt: now + BLOCK_MS });
    throw new AppError(401, "Não autorizado");
  }

  next();
}
