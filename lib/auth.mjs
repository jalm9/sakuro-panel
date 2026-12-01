// Acceso con una única contraseña (PANEL_PASSWORD). Suficiente para un panel de un solo usuario;
// si más adelante entran clientes, hará falta un sistema de usuarios.
import crypto from 'node:crypto';

const hmac = (value) =>
  crypto.createHmac('sha256', `${process.env.SESSION_SECRET ?? ''}:${process.env.PANEL_PASSWORD ?? ''}`).update(value).digest('hex');
const same = (a, b) => a.length === b.length && crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b));

export const COOKIE = 'panel';
export const passwordSet = () => Boolean(process.env.PANEL_PASSWORD);
export const sessionToken = () => hmac('sesion-v1');
export const isAuthed = (cookie) => Boolean(cookie) && passwordSet() && same(String(cookie), sessionToken());
export const checkPassword = (input) => passwordSet() && same(hmac(String(input ?? '')), hmac(process.env.PANEL_PASSWORD));
