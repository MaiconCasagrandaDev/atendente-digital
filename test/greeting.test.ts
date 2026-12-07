import { describe, expect, it } from "vitest";
import { isPlainGreeting, welcomeMessage } from "../src/lib/greeting";

describe("isPlainGreeting", () => {
  it.each([
    "oi", "Oi!", "oii", "oiee", "OIE", "olá", "Ola!!", "opa", "eae", "e aí",
    "bom dia", "Boa noite!", "boa tarde", "oi, boa noite", "olá, tudo bem?",
    "oi tudo bem", "Oi, bom dia! Tudo bem?", "👋", "  oi  ",
  ])("aceita %j", (text) => {
    expect(isPlainGreeting(text)).toBe(true);
  });

  it.each([
    "oi, quero 2 x-burguer", "boa noite, tem pizza?", "quero um x-tudo", "sim",
    "obrigado", "bom", "", "oi 👋 quero pedir", "olá, qual o horário?",
  ])("recusa %j", (text) => {
    expect(isPlainGreeting(text)).toBe(false);
  });
});

describe("welcomeMessage", () => {
  const base = {
    storeName: "Lanchonete do Bairro",
    menuUrl: "https://exemplo.com/cardapio",
    open: true,
    hours: "todos os dias, das 18:00 às 23:00",
  };

  it("loja aberta: saudação, nome da loja e link do cardápio", () => {
    const texto = welcomeMessage(base);
    expect(texto).toContain("Olá! 👋");
    expect(texto).toContain("*Lanchonete do Bairro*");
    expect(texto).toContain("https://exemplo.com/cardapio");
    expect(texto).not.toContain("fechados");
  });

  it("loja fechada: avisa o horário e ainda mostra o cardápio", () => {
    const texto = welcomeMessage({ ...base, open: false });
    expect(texto).toContain("No momento estamos fechados");
    expect(texto).toContain("das 18:00 às 23:00");
    expect(texto).toContain("https://exemplo.com/cardapio");
    expect(texto).not.toContain("Faça seu pedido");
  });

  it("sem endereço público, não manda link", () => {
    const texto = welcomeMessage({ ...base, menuUrl: undefined });
    expect(texto).not.toContain("http");
    expect(texto).toContain("Me conte o que você deseja");
  });
});
