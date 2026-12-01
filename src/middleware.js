import { defineMiddleware } from 'astro:middleware';
import { COOKIE, isAuthed, passwordSet } from '../lib/auth.mjs';

const LOOPBACK = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1']);
const fromThisComputer = (ctx) => {
  try {
    return LOOPBACK.has(ctx.clientAddress);
  } catch {
    return false;
  }
};

export const onRequest = defineMiddleware((ctx, next) => {
  const path = ctx.url.pathname;
  if (path === '/entrar' || path.startsWith('/_')) return next();
  if (!passwordSet()) {
    // Sin contraseña, el panel solo se abre desde este mismo ordenador.
    if (fromThisComputer(ctx)) return next();
    return new Response('Sin PANEL_PASSWORD el panel solo se abre desde el propio ordenador.', { status: 403 });
  }
  if (isAuthed(ctx.cookies.get(COOKIE)?.value)) return next();
  return ctx.redirect('/entrar');
});
