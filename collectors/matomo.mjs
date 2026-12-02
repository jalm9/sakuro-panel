// Trae las visitas de Matomo (instalado en tu hosting) para cada web. Una vez al día.
// Requiere MATOMO_URL (p. ej. https://stats.tudominio.es) y MATOMO_TOKEN (token de autenticación
// de un usuario con acceso de lectura); cada web necesita su matomo_site_id.
import { all, upsert, mode } from '../lib/store.mjs';

const BASE = (process.env.MATOMO_URL || '').replace(/\/(index\.php)?$/, '');
const DAYS = 35; // rehace los últimos días por si Matomo archivó visitas tarde

// El token va en el cuerpo de una petición POST: Matomo no lo acepta en la URL si el token se
// creó con «solo peticiones seguras», que es lo recomendado.
async function api(method, params) {
  const body = new URLSearchParams({ module: 'API', method, format: 'JSON', token_auth: process.env.MATOMO_TOKEN, ...params });
  const res = await fetch(`${BASE}/index.php`, {
    method: 'POST',
    body,
    headers: { Accept: 'application/json', 'User-Agent': 'SakuroPanel/0.1' },
    signal: AbortSignal.timeout(60000),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`Matomo respondió ${res.status} en ${method}`);
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error(`Matomo no devolvió JSON en ${method} (¿es correcta MATOMO_URL?)`);
  }
  if (data?.result === 'error') throw new Error(`Matomo: ${data.message}`);
  return data;
}

const pathOf = (row) => {
  try {
    return row.url ? new URL(row.url).pathname : row.label;
  } catch {
    return row.label;
  }
};

if (mode() === 'demo') {
  console.error('Modo demo (PANEL_DEMO=true): los recolectores no se ejecutan con datos de ejemplo.');
  process.exit(1);
}
if (!BASE || !process.env.MATOMO_TOKEN) {
  console.log('Matomo sin configurar (MATOMO_URL, MATOMO_TOKEN): se omite.');
  process.exit(0);
}

let failed = 0;
for (const site of await all('sites', { order: ['name', 'asc'] })) {
  if (!site.matomo_site_id) continue;
  const idSite = site.matomo_site_id;
  try {
    // Las fechas van en la zona horaria que tenga la web en Matomo.
    const daily = { idSite, period: 'day', date: `last${DAYS}` };
    const [visits, actions] = await Promise.all([api('VisitsSummary.get', daily), api('Actions.get', daily)]);
    const rows = Object.keys(visits).map((day) => {
      const v = Array.isArray(visits[day]) ? {} : visits[day]; // los días sin visitas llegan como []
      const a = Array.isArray(actions[day]) ? {} : actions[day] ?? {};
      return { site_id: site.slug, day, visitors: v.nb_uniq_visitors ?? v.nb_visits ?? 0, pageviews: a.nb_pageviews ?? 0 };
    });
    await upsert('traffic_daily', rows, ['site_id', 'day']);

    const range = { idSite, period: 'range', date: 'last30', flat: '1', filter_limit: '10', filter_sort_column: 'nb_visits', filter_sort_order: 'desc' };
    const [pages, refs] = await Promise.all([api('Actions.getPageUrls', range), api('Referrers.getAll', range)]);
    const taken_at = new Date().toISOString();
    await upsert('snapshots', [
      { site_id: site.slug, kind: 'top_pages', taken_at, data: pages.slice(0, 10).map((r) => ({ x: pathOf(r), y: r.nb_visits ?? r.nb_hits ?? 0 })) },
      {
        site_id: site.slug, kind: 'top_referrers', taken_at,
        // Tipo 1 = entrada directa (según la versión de Matomo la columna se llama referrer_type o referer_type)
        data: refs.slice(0, 10).map((r) => ({ x: Number(r.referrer_type ?? r.referer_type) === 1 || r.label === 'Direct Entry' ? '(directo)' : r.label, y: r.nb_visits ?? 0 })),
      },
    ], ['site_id', 'kind']);
    console.log(`ok   ${site.slug.padEnd(28)} ${rows.length} días`);
  } catch (e) {
    failed++;
    console.error(`FALLO ${site.slug.padEnd(28)} ${e.message}`);
  }
}
process.exitCode = failed ? 1 : 0; // sin process.exit(): en Windows puede romper al cerrar conexiones de fetch
