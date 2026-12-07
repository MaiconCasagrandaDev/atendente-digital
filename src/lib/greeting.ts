import { normalizeText } from "./text";

// Cumprimentos que, sozinhos, recebem a mensagem de boas-vindas (sem chamar a IA)
const CUMPRIMENTOS = new Set([
  "ola", "opa", "eae", "eai", "e ai", "salve", "hello", "hi",
  "bom dia", "boa tarde", "boa noite",
  "tudo bem", "tudo bom", "como vai",
]);

// "oi", "oii", "oie", "oiee": o "oi" esticado de vários jeitos
const OI = /^o+i+e*$/;

// Só a mensagem inteira conta: "oi, quero 2 x-burguer" vai para a IA.
// Aceita combinações curtas, como "oi, boa noite" ou "olá, tudo bem?".
export function isPlainGreeting(text: string) {
  if (/^\s*(👋|🙋|🙋‍♂️|🙋‍♀️)+\s*$/u.test(text)) return true;

  const limpo = normalizeText(text)
    .replace(/[^a-z\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!limpo) return false;

  // Quebra em partes conhecidas: cada pedaço precisa ser um cumprimento
  let resto = limpo;
  let partes = 0;
  while (resto && partes < 4) {
    const palavras = resto.split(" ");
    const encontrado = [3, 2, 1]
      .map((n) => palavras.slice(0, n).join(" "))
      .find((trecho) => trecho && (CUMPRIMENTOS.has(trecho) || (!trecho.includes(" ") && OI.test(trecho))));
    if (!encontrado) return false;
    resto = resto.slice(encontrado.length).trim();
    partes++;
  }
  return resto === "";
}

type WelcomeParams = {
  storeName: string;
  menuUrl?: string; // sem endereço público, a mensagem não leva link
  open: boolean;
  hours: string; // ex.: "todos os dias, das 18:00 às 23:00"
};

// Mensagem de boas-vindas: sempre a mesma, montada pelo código
export function welcomeMessage({ storeName, menuUrl, open, hours }: WelcomeParams) {
  const saudacao = `Olá! 👋 Seja bem-vindo(a) à *${storeName}*.`;

  if (!open) {
    const cardapio = menuUrl ? `\n\nEnquanto isso, você pode conferir nosso cardápio:\n${menuUrl}` : "";
    return `${saudacao}\n\nNo momento estamos fechados. 😕 Nosso horário é ${hours}.${cardapio}`;
  }

  if (!menuUrl) {
    return `${saudacao}\n\nMe conte o que você deseja pedir. 😊`;
  }

  return `${saudacao}\n\nFaça seu pedido pelo nosso cardápio com fotos:\n${menuUrl}\n\nSe preferir, é só me dizer aqui o que deseja. 😊`;
}
