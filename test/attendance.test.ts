import { describe, expect, it } from "vitest";
import { attendanceAction, isHumanRequest, isInsideServiceWindow } from "../src/lib/attendance";

describe("attendanceAction", () => {
  const agora = new Date("2026-12-07T20:00:00-03:00");
  const daqui = (min: number) => new Date(agora.getTime() + min * 60_000);

  it("com o robô, o robô responde", () => {
    expect(attendanceAction({ attendance: "BOT", botResumesAt: null }, agora)).toBe("bot");
  });

  it("esperando ou com atendente, dentro do prazo: o robô fica quieto", () => {
    expect(attendanceAction({ attendance: "WAITING", botResumesAt: daqui(10) }, agora)).toBe("paused");
    expect(attendanceAction({ attendance: "HUMAN", botResumesAt: daqui(1) }, agora)).toBe("paused");
  });

  it("prazo vencido: o robô volta", () => {
    expect(attendanceAction({ attendance: "WAITING", botResumesAt: daqui(-1) }, agora)).toBe("resume");
    expect(attendanceAction({ attendance: "HUMAN", botResumesAt: agora }, agora)).toBe("resume");
  });

  it("sem prazo marcado, continua pausado (o atendente devolve pelo painel)", () => {
    expect(attendanceAction({ attendance: "HUMAN", botResumesAt: null }, agora)).toBe("paused");
  });
});

describe("isHumanRequest", () => {
  it.each([
    "atendente", "Atendente!", "humano", "atendimento humano", "atendente por favor",
    "quero falar com um atendente", "Quero falar com uma pessoa", "queria falar com alguém",
    "falar com atendente", "posso falar com o gerente?", "chamar o atendente pf",
    "me passa pra um atendente", "preciso falar com uma pessoa de verdade",
    "oi, quero falar com um atendente", "tem como falar com alguém?",
  ])("aceita %j", (text) => {
    expect(isHumanRequest(text)).toBe(true);
  });

  it.each([
    "o atendente disse que ia chegar", "quero um x-burguer", "atendente, quero 2 cocas",
    "oi", "sim", "falar", "quero falar com um atendente sobre o pedido 12 que veio errado e frio",
  ])("recusa %j", (text) => {
    expect(isHumanRequest(text)).toBe(false);
  });
});

describe("isInsideServiceWindow", () => {
  const agora = new Date("2026-12-07T20:00:00-03:00");
  const horasAtras = (h: number) => new Date(agora.getTime() - h * 60 * 60_000);

  it("cliente escreveu há menos de 24 horas: pode responder", () => {
    expect(isInsideServiceWindow(horasAtras(1), agora)).toBe(true);
    expect(isInsideServiceWindow(horasAtras(23.9), agora)).toBe(true);
  });

  it("24 horas ou mais: a janela fechou", () => {
    expect(isInsideServiceWindow(horasAtras(24), agora)).toBe(false);
    expect(isInsideServiceWindow(horasAtras(48), agora)).toBe(false);
  });

  it("cliente que nunca escreveu: não pode", () => {
    expect(isInsideServiceWindow(null, agora)).toBe(false);
  });
});
