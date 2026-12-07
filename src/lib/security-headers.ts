import type { RequestHandler } from "express";

// Política de conteúdo: o navegador só carrega o que vem do próprio servidor.
// As páginas têm <script> e <style> dentro do HTML, por isso o 'unsafe-inline';
// o resto (outros sites, <object>, ser aberto dentro de um iframe) fica bloqueado.
const CSP = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: https:", // fotos dos produtos podem vir de outro site (https)
  "connect-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

// Headers de segurança em todas as respostas (o que o pacote helmet faria)
export const securityHeaders: RequestHandler = (req, res, next) => {
  res.setHeader("Content-Security-Policy", CSP);
  res.setHeader("X-Content-Type-Options", "nosniff"); // não "adivinha" o tipo do arquivo
  res.setHeader("X-Frame-Options", "DENY"); // navegadores antigos: sem iframe
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader("Cross-Origin-Opener-Policy", "same-origin");
  res.setHeader("Permissions-Policy", "camera=(), geolocation=(), payment=(), usb=()");

  // HTTPS obrigatório por 6 meses, só quando a conexão já é HTTPS (no Render é)
  if (req.secure) {
    res.setHeader("Strict-Transport-Security", "max-age=15552000");
  }

  next();
};
