import { defineMiddleware } from 'astro:middleware';
import { COOKIE, isAuthed, passwordSet } from '../lib/auth.mjs';

export const onRequest = defineMiddleware((ctx, next) => {
  const path = ctx.url.pathname;
  if (path === '/entrar' || path.startsWith('/_')) return next();
  if (!passwordSet()) {
    // Sin contraseña solo se permite en desarrollo local.
    if (import.meta.env.DEV) return next();
    return new Response('Define PANEL_PASSWORD y SESSION_SECRET para abrir el panel.', { status: 503 });
  }
  if (isAuthed(ctx.cookies.get(COOKIE)?.value)) return next();
  return ctx.redirect('/entrar');
});
