// Trae las visitas de Umami (analítica sin cookies) para cada web. Una vez al día.
// Requiere UMAMI_URL y UMAMI_API_KEY; cada web necesita su umami_website_id.
import { all, upsert, mode } from '../lib/store.mjs';
import { daysAgo } from '../lib/format.mjs';

const BASE = (process.env.UMAMI_URL || '').replace(/\/$/, '');
const TZ = process.env.PANEL_TIMEZONE || 'Europe/Madrid';

async function api(path, params) {
  const res = await fetch(`${BASE}/api${path}?${new URLSearchParams(params)}`, {
    headers: { Authorization: `Bearer ${process.env.UMAMI_API_KEY}`, Accept: 'application/json' },
    signal: AbortSignal.timeout(30000),
  });
  if (!res.ok) throw new Error(`Umami respondió ${res.status} en ${path}`);
  return res.json();
}

if (mode() === 'demo') {
  console.error('Modo demo (PANEL_DEMO=true): los recolectores no se ejecutan con datos de ejemplo.');
  process.exit(1);
}
if (!BASE || !process.env.UMAMI_API_KEY) {
  console.log('Umami sin configurar (UMAMI_URL, UMAMI_API_KEY): se omite.');
  process.exit(0);
}
const now = new Date();
let failed = 0;
for (const site of await all('sites', { order: ['name', 'asc'] })) {
  if (!site.umami_website_id) continue;
  const id = site.umami_website_id;
  try {
    // 35 días: rehace los últimos días por si llegaron visitas tarde
    const series = await api(`/websites/${id}/pageviews`, { startAt: daysAgo(35, now).getTime(), endAt: now.getTime(), unit: 'day', timezone: TZ });
    const days = new Map();
    for (const p of series.pageviews ?? []) days.set(String(p.x).slice(0, 10), { pageviews: p.y, visitors: 0 });
    for (const s of series.sessions ?? []) (days.get(String(s.x).slice(0, 10)) ?? days.set(String(s.x).slice(0, 10), { pageviews: 0 }).get(String(s.x).slice(0, 10))).visitors = s.y;
    await upsert('traffic_daily', [...days].map(([day, v]) => ({ site_id: site.slug, day, visitors: v.visitors ?? 0, pageviews: v.pageviews ?? 0 })), ['site_id', 'day']);

    const range = { startAt: daysAgo(30, now).getTime(), endAt: now.getTime(), limit: 10 };
    const [pages, refs] = await Promise.all([
      api(`/websites/${id}/metrics`, { ...range, type: 'path' }),
      api(`/websites/${id}/metrics`, { ...range, type: 'referrer' }),
    ]);
    const taken_at = now.toISOString();
    await upsert('snapshots', [
      { site_id: site.slug, kind: 'top_pages', taken_at, data: pages.slice(0, 10) },
      { site_id: site.slug, kind: 'top_referrers', taken_at, data: refs.slice(0, 10).map((r) => ({ ...r, x: r.x || '(directo)' })) },
    ], ['site_id', 'kind']);
    console.log(`ok   ${site.slug.padEnd(28)} ${days.size} días`);
  } catch (e) {
    failed++;
    console.error(`FALLO ${site.slug.padEnd(28)} ${e.message}`);
  }
}
process.exitCode = failed ? 1 : 0; // sin process.exit(): en Windows puede romper al cerrar conexiones de fetch
