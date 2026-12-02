// Lanza Google PageSpeed Insights (móvil y escritorio) para cada web. Una vez al día.
// Requiere PAGESPEED_API_KEY (gratuita, desde Google Cloud Console).
import { all, insert, mode } from '../lib/store.mjs';

const API = process.env.PAGESPEED_API_URL || 'https://www.googleapis.com/pagespeedonline/v5/runPagespeed';
const score = (c) => (c?.score == null ? null : Math.round(c.score * 100));

async function run(site, strategy) {
  const qs = new URLSearchParams({ url: site.url, strategy });
  for (const c of ['performance', 'accessibility', 'best-practices', 'seo']) qs.append('category', c);
  if (process.env.PAGESPEED_API_KEY) qs.set('key', process.env.PAGESPEED_API_KEY);
  const res = await fetch(`${API}?${qs}`, { signal: AbortSignal.timeout(120000) });
  if (!res.ok) throw new Error(`PageSpeed respondió ${res.status}`);
  const j = await res.json();
  const cat = j.lighthouseResult?.categories ?? {};
  const audits = j.lighthouseResult?.audits ?? {};
  const field = j.loadingExperience?.metrics ?? {}; // datos reales de usuarios (CrUX); vacío en webs con poco tráfico
  return {
    site_id: site.slug, run_at: new Date().toISOString(), strategy,
    performance: score(cat.performance), accessibility: score(cat.accessibility),
    best_practices: score(cat['best-practices']), seo: score(cat.seo),
    lcp_ms: Math.round(audits['largest-contentful-paint']?.numericValue ?? 0) || null,
    cls: audits['cumulative-layout-shift']?.numericValue ?? null,
    tbt_ms: Math.round(audits['total-blocking-time']?.numericValue ?? 0),
    field_lcp_ms: field.LARGEST_CONTENTFUL_PAINT_MS?.percentile ?? null,
    field_inp_ms: field.INTERACTION_TO_NEXT_PAINT?.percentile ?? null,
    field_cls: field.CUMULATIVE_LAYOUT_SHIFT_SCORE ? field.CUMULATIVE_LAYOUT_SHIFT_SCORE.percentile / 100 : null,
  };
}

if (mode() === 'demo') {
  console.error('Modo demo (PANEL_DEMO=true): los recolectores no se ejecutan con datos de ejemplo.');
  process.exit(1);
}
let failed = 0;
if (!process.env.PAGESPEED_API_KEY) {
  // Sin clave, Google limita tanto las peticiones que casi siempre responde 429.
  console.log('PageSpeed sin configurar (PAGESPEED_API_KEY): se omite.');
  process.exit(0);
}
for (const site of await all('sites', { order: ['name', 'asc'] })) {
  for (const strategy of ['mobile', 'desktop']) {
    try {
      const row = await run(site, strategy);
      await insert('pagespeed_runs', row);
      console.log(`ok   ${site.slug.padEnd(28)} ${strategy.padEnd(8)} ${row.performance}`);
    } catch (e) {
      failed++;
      console.error(`FALLO ${site.slug.padEnd(28)} ${strategy.padEnd(8)} ${e.message}`);
    }
  }
}
process.exitCode = failed ? 1 : 0; // sin process.exit(): en Windows puede romper al cerrar conexiones de fetch
