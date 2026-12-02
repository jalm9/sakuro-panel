// Lee el estado de cada WordPress a través del plugin wordpress/sakuro-panel-status.php. Una vez al día.
import { all, upsert, mode } from '../lib/store.mjs';

if (mode() === 'demo') {
  console.error('Modo demo (PANEL_DEMO=true): los recolectores no se ejecutan con datos de ejemplo.');
  process.exit(1);
}
let failed = 0;
for (const site of await all('sites', { order: ['name', 'asc'] })) {
  if (site.platform !== 'wordpress' || !site.wp_token) continue;
  try {
    const res = await fetch(new URL('/wp-json/sakuro-panel/v1/status', site.url), {
      headers: { 'X-Sakuro-Token': site.wp_token },
      signal: AbortSignal.timeout(30000),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    await upsert('snapshots', { site_id: site.slug, kind: 'wordpress', taken_at: new Date().toISOString(), data }, ['site_id', 'kind']);
    console.log(`ok   ${site.slug.padEnd(28)} WP ${data.wp_version}, ${data.plugin_updates?.length ?? 0} plugins por actualizar`);
  } catch (e) {
    failed++;
    console.error(`FALLO ${site.slug.padEnd(28)} ${e.message}`);
  }
}
process.exitCode = failed ? 1 : 0; // sin process.exit(): en Windows puede romper al cerrar conexiones de fetch
