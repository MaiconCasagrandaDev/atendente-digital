import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Request, Response } from "express";
import { requireAdmin } from "../src/lib/auth";
import { AppError } from "../src/lib/errors";

// Devolve "ok" se passou, ou o status do erro
function tentar(ip: string, chave?: string) {
  const req = { ip, header: (nome: string) => (nome === "x-admin-key" ? chave : undefined) } as unknown as Request;
  const next = vi.fn();
  try {
    requireAdmin(req, {} as Response, next);
    return next.mock.calls.length === 1 ? "ok" : "sem next";
  } catch (error) {
    return error instanceof AppError ? error.status : "outro erro";
  }
}

describe("requireAdmin", () => {
  beforeEach(() => vi.stubEnv("ADMIN_API_KEY", "chave-certa"));
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.useRealTimers();
  });

  it("libera com a chave certa e recusa com a errada ou sem chave", () => {
    expect(tentar("10.0.0.1", "chave-certa")).toBe("ok");
    expect(tentar("10.0.0.1", "chave-errada")).toBe(401);
    expect(tentar("10.0.0.1")).toBe(401);
  });

  it("depois de 10 erros bloqueia o IP, mesmo com a chave certa", () => {
    for (let i = 0; i < 10; i++) expect(tentar("10.0.0.2", "errada")).toBe(401);
    expect(tentar("10.0.0.2", "chave-certa")).toBe(429);
    expect(tentar("10.0.0.3", "chave-certa")).toBe("ok"); // outro IP segue normal
  });

  it("acertos não contam como tentativa", () => {
    for (let i = 0; i < 30; i++) expect(tentar("10.0.0.4", "chave-certa")).toBe("ok");
  });

  it("libera de novo depois de 15 minutos", () => {
    vi.useFakeTimers();
    for (let i = 0; i < 10; i++) tentar("10.0.0.5", "errada");
    expect(tentar("10.0.0.5", "chave-certa")).toBe(429);
    vi.advanceTimersByTime(15 * 60_000 + 1);
    expect(tentar("10.0.0.5", "chave-certa")).toBe("ok");
  });

  it("sem ADMIN_API_KEY no servidor, responde 503", () => {
    vi.stubEnv("ADMIN_API_KEY", "");
    expect(tentar("10.0.0.6", "qualquer")).toBe(503);
  });
});
