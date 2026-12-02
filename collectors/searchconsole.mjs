// Trae clics, impresiones y posición de Google Search Console. Una vez al día.
// Requiere GOOGLE_SERVICE_ACCOUNT_JSON (el JSON completo de una cuenta de servicio) y que esa cuenta
// esté añadida como usuario en cada propiedad de Search Console. Cada web necesita gsc_property,
// p. ej. "sc-domain:ejemplo.es" o "https://www.ejemplo.es/".
import { JWT } from 'google-auth-library';
import { all, upsert, mode } from '../lib/store.mjs';
import { dayKey, daysAgo } from '../lib/format.mjs';

if (mode() === 'demo') {
  console.error('Modo demo (PANEL_DEMO=true): los recolectores no se ejecutan con datos de ejemplo.');
  process.exit(1);
}
if (!process.env.GOOGLE_SERVICE_ACCOUNT_JSON) {
  console.log('Search Console sin configurar (GOOGLE_SERVICE_ACCOUNT_JSON): se omite.');
  process.exit(0);
}
const creds = JSON.parse(process.env.GOOGLE_SERVICE_ACCOUNT_JSON);
const auth = new JWT({ email: creds.client_email, key: creds.private_key, scopes: ['https://www.googleapis.com/auth/webmasters.readonly'] });

async function query(property, body) {
  const res = await auth.request({
    url: `https://www.googleapis.com/webmasters/v3/sites/${encodeURIComponent(property)}/searchAnalytics/query`,
    method: 'POST',
    data: body,
  });
  return res.data.rows ?? [];
}

const now = new Date();
// Search Console publica los datos con 2-3 días de retraso
const range = (days) => ({ startDate: dayKey(daysAgo(days + 3, now)), endDate: dayKey(daysAgo(3, now)) });
let failed = 0;
for (const site of await all('sites', { order: ['name', 'asc'] })) {
  if (!site.gsc_property) continue;
  try {
    const daily = await query(site.gsc_property, { ...range(35), dimensions: ['date'] });
    await upsert('search_daily', daily.map((r) => ({
      site_id: site.slug, day: r.keys[0], clicks: r.clicks, impressions: r.impressions, position: +r.position.toFixed(1),
    })), ['site_id', 'day']);
    const top = await query(site.gsc_property, { ...range(28), dimensions: ['query'], rowLimit: 10 });
    await upsert('snapshots', {
      site_id: site.slug, kind: 'search_queries', taken_at: now.toISOString(),
      data: top.map((r) => ({ query: r.keys[0], clicks: r.clicks, impressions: r.impressions, position: +r.position.toFixed(1) })),
    }, ['site_id', 'kind']);
    console.log(`ok   ${site.slug.padEnd(28)} ${daily.length} días`);
  } catch (e) {
    failed++;
    console.error(`FALLO ${site.slug.padEnd(28)} ${e.message}`);
  }
}
process.exitCode = failed ? 1 : 0; // sin process.exit(): en Windows puede romper al cerrar conexiones de fetch
