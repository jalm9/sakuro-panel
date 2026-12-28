// Comprueba que cada web responde, mide el tiempo de respuesta y la caducidad del SSL.
// Pensado para ejecutarse cada 15 minutos.
import tls from 'node:tls';
import { all, insert, upsert, mode } from '../lib/store.mjs';
import { dayKey, duration } from '../lib/format.mjs';
import { sendEmail, mailReady } from '../lib/mail.mjs';
import { online } from '../lib/net.mjs';

const TIMEOUT = 15000;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function ping(url) {
  const t0 = performance.now();
  try {
    const res = await fetch(url, {
      redirect: 'follow',
      signal: AbortSignal.timeout(TIMEOUT),
      headers: { 'User-Agent': 'SakuroPanel/0.1 (comprobacion de disponibilidad)' },
    });
    await res.arrayBuffer();
    const ms = Math.round(performance.now() - t0);
    return { ok: res.status < 400, status: res.status, ms, error: res.status < 400 ? null : `HTTP ${res.status}` };
  } catch (e) {
    const reason = e.name === 'TimeoutError' ? `Sin respuesta en ${TIMEOUT / 1000} s` : e.cause?.code || e.message;
    return { ok: false, status: null, ms: null, error: String(reason) };
  }
}

function sslValidTo(url) {
  const u = new URL(url);
  if (u.protocol !== 'https:') return Promise.resolve(null);
  return new Promise((resolve) => {
    const socket = tls.connect({ host: u.hostname, port: u.port || 443, servername: u.hostname, timeout: 8000 }, () => {
      const cert = socket.getPeerCertificate();
      socket.end();
      resolve(cert?.valid_to ? new Date(cert.valid_to).toISOString() : null);
    });
    socket.on('error', () => resolve(null));
    socket.on('timeout', () => { socket.destroy(); resolve(null); });
  });
}

async function alert(site, subject, text) {
  if (!mailReady() || !process.env.ALERT_EMAIL) return;
  try {
    await sendEmail({ to: process.env.ALERT_EMAIL, subject, html: `<p>${text}</p><p><a href="${site.url}">${site.url}</a></p>` });
  } catch (e) {
    console.error(`  no se pudo enviar el aviso: ${e.message}`);
  }
}

async function checkSite(site) {
  let r = await ping(site.url);
  if (!r.ok) {
    await sleep(Number(process.env.RETRY_MS ?? 8000)); // un segundo intento evita falsas alarmas por un fallo puntual
    r = await ping(site.url);
  }
  // Sin respuesta y sin internet: el corte es de este equipo, así que no se anota como caída.
  if (!r.ok && r.status === null && !(await online())) {
    console.log(`omitida ${site.slug.padEnd(25)} sin conexión a internet en este equipo`);
    return null;
  }
  const now = new Date();
  const [prev] = await all('site_state', { eq: { site_id: site.slug } });
  const ssl = (await sslValidTo(site.url)) ?? prev?.ssl_valid_to ?? null;

  await insert('uptime_checks', { site_id: site.slug, checked_at: now.toISOString(), ok: r.ok, status_code: r.status, response_ms: r.ms, error: r.error });
  await upsert('site_state', {
    site_id: site.slug, last_check_at: now.toISOString(), last_ok: r.ok, last_status: r.status, last_ms: r.ms, last_error: r.error,
    down_since: r.ok ? null : prev?.down_since ?? now.toISOString(), ssl_valid_to: ssl,
  }, ['site_id']);

  const day = dayKey(now);
  const today = await all('uptime_checks', { eq: { site_id: site.slug }, gte: ['checked_at', `${day}T00:00:00.000Z`], order: ['checked_at', 'asc'] });
  const okRows = today.filter((c) => c.ok);
  await upsert('uptime_daily', {
    site_id: site.slug, day, checks: today.length, ok_checks: okRows.length,
    avg_ms: okRows.length ? Math.round(okRows.reduce((a, c) => a + c.response_ms, 0) / okRows.length) : null,
  }, ['site_id', 'day']);

  if (!r.ok && prev?.last_ok !== false) await alert(site, `Caída: ${site.name}`, `${site.name} no responde (${r.error}).`);
  if (r.ok && prev?.last_ok === false) await alert(site, `Recuperada: ${site.name}`, `${site.name} vuelve a responder tras ${duration(prev.down_since ?? prev.last_check_at, now)}.`);

  console.log(`${r.ok ? 'ok  ' : 'FALLO'} ${site.slug.padEnd(28)} ${r.ok ? `${r.ms} ms` : r.error}`);
  return r.ok;
}

if (mode() === 'demo') {
  console.error('Modo demo (PANEL_DEMO=true): los recolectores no se ejecutan con datos de ejemplo.');
  process.exit(1);
}
const sites = await all('sites', { order: ['name', 'asc'] });
const results = await Promise.allSettled(sites.map(checkSite));
const errors = results.filter((r) => r.status === 'rejected');
errors.forEach((e) => console.error(e.reason));
process.exitCode = errors.length ? 1 : 0; // sin process.exit(): en Windows puede romper al cerrar conexiones de fetch
