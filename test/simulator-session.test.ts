import { describe, expect, it } from "vitest";
import { SESSION_PATTERN, simulatorPhone } from "../src/lib/simulator-session";

describe("simulatorPhone", () => {
  const sessao = "a".repeat(48);

  it("gera um telefone fictício no formato 559900 + 7 dígitos", () => {
    expect(simulatorPhone(sessao, "chave")).toMatch(/^559900\d{7}$/);
  });

  it("a mesma sessão dá sempre o mesmo telefone", () => {
    expect(simulatorPhone(sessao, "chave")).toBe(simulatorPhone(sessao, "chave"));
  });

  it("sessões diferentes dão telefones diferentes", () => {
    expect(simulatorPhone("b".repeat(48), "chave")).not.toBe(simulatorPhone(sessao, "chave"));
  });

  it("depende da chave do servidor", () => {
    expect(simulatorPhone(sessao, "outra")).not.toBe(simulatorPhone(sessao, "chave"));
  });
});

describe("SESSION_PATTERN", () => {
  it("aceita a sessão do simulador (48 letras hexadecimais)", () => {
    expect(SESSION_PATTERN.test("0123456789abcdef".repeat(3))).toBe(true);
  });

  it("recusa telefone, texto curto e caracteres estranhos", () => {
    expect(SESSION_PATTERN.test("5554999999999")).toBe(false);
    expect(SESSION_PATTERN.test("abc")).toBe(false);
    expect(SESSION_PATTERN.test("a".repeat(40) + "<script>")).toBe(false);
  });
});
