// Datos de ejemplo para ver el panel funcionando antes de conectar nada.
// Las cifras son inventadas; solo los nombres de las webs se parecen a las reales.
import { dayKey, daysAgo } from './format.mjs';

function rng(seed) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const SITES = [
  { slug: 'hostel-raices', name: 'Hostel Raíces', url: 'https://hostelraices.com', client_name: 'Propia', platform: 'wordpress', base: 95, perf: 78 },
  { slug: 'casas-rurales-yeste', name: 'Casas Rurales Zumeta Valle', url: 'https://casasruralesenyeste.es', client_name: 'Zumeta Valle', platform: 'wordpress', base: 140, perf: 61 },
  { slug: 'delia-rodriguez-mk', name: 'Delia Rodríguez MK', url: 'https://deliarodriguezmarketing.com', client_name: 'Delia Rodríguez', platform: 'wordpress', base: 55, perf: 88 },
  { slug: 'silvestres', name: 'Silvestres', url: 'https://silvestres.example', client_name: 'Silvestres', platform: 'astro', base: 38, perf: 99 },
  { slug: 'queseria-ejemplo', name: 'Quesería de ejemplo', url: 'https://queseria-ejemplo.example', client_name: 'Cliente ficticio', platform: 'wordpress', base: 70, perf: 43 },
];

const PAGES = ['/', '/alojamientos/', '/contacto/', '/reservas/', '/que-ver-en-la-sierra/', '/rutas/', '/galeria/', '/blog/'];
const REFS = ['google.com', '(directo)', 'instagram.com', 'booking.com', 'facebook.com', 'bing.com'];
const QUERIES = ['casa rural sierra de segura', 'alojamiento santiago pontones', 'casas rurales con chimenea', 'que ver en pontones', 'nacimiento del segura alojamiento', 'casa rural grupos jaen'];
const PLUGINS = ['Elementor', 'MotoPress Hotel Booking', 'Yoast SEO', 'WP Rocket', 'JetEngine', 'UpdraftPlus', 'WooCommerce'];

export function generateDemo(now = new Date()) {
  const db = {
    sites: [], site_state: [], uptime_checks: [], uptime_daily: [], pagespeed_runs: [],
    traffic_daily: [], search_daily: [], snapshots: [], reports_sent: [],
  };

  SITES.forEach((s, idx) => {
    const r = rng(1000 + idx * 77);
    const down = s.slug === 'queseria-ejemplo';
    db.sites.push({
      slug: s.slug, name: s.name, url: s.url, client_name: s.client_name,
      client_email: s.client_name === 'Propia' ? null : 'cliente@example.com',
      platform: s.platform, umami_website_id: 'demo', gsc_property: 'demo', wp_token: null,
      domain_expires: dayKey(daysAgo(-(idx === 1 ? 21 : 120 + idx * 60), now)),
      report_enabled: s.client_name !== 'Propia', created_at: daysAgo(400, now).toISOString(),
    });

    for (let d = 89; d >= 0; d--) {
      const date = daysAgo(d, now);
      const day = dayKey(date);
      const weekend = [0, 6].includes(date.getUTCDay()) ? 1.35 : 1;
      const trend = 1 + (89 - d) / 300;
      const visitors = Math.round(s.base * weekend * trend * (0.75 + r() * 0.5));
      db.traffic_daily.push({ site_id: s.slug, day, visitors, pageviews: Math.round(visitors * (1.8 + r())) });

      const impressions = Math.round(visitors * (6 + r() * 4));
      const clicks = Math.round(visitors * (0.35 + r() * 0.2));
      db.search_daily.push({ site_id: s.slug, day, clicks, impressions, position: +(9 + r() * 6).toFixed(1) });

      let checks = 96, ok = 96;
      if (down && d === 0) ok = 93;
      else if (r() < 0.03) ok = 96 - Math.ceil(r() * 6);
      db.uptime_daily.push({ site_id: s.slug, day, checks, ok_checks: ok, avg_ms: Math.round(380 + idx * 90 + r() * 220) });

      if (d < 30) {
        for (const strategy of ['mobile', 'desktop']) {
          const bump = strategy === 'desktop' ? 12 : 0;
          const performance = Math.max(20, Math.min(100, Math.round(s.perf + bump + (r() - 0.5) * 8)));
          const slow = (100 - s.perf) / 100;
          db.pagespeed_runs.push({
            site_id: s.slug, run_at: new Date(date.getTime() - 3600000).toISOString(), strategy,
            performance, accessibility: 90 + Math.round(r() * 8), best_practices: 92 + Math.round(r() * 8), seo: 88 + Math.round(r() * 12),
            lcp_ms: Math.round(1400 + slow * 5200 + r() * 300), cls: +(0.02 + slow * 0.25 * r()).toFixed(3), tbt_ms: Math.round(60 + slow * 900),
            field_lcp_ms: Math.round(1600 + slow * 4200), field_inp_ms: Math.round(110 + slow * 420), field_cls: +(0.03 + slow * 0.18).toFixed(3),
          });
        }
      }
    }

    db.site_state.push({
      site_id: s.slug, last_check_at: new Date(now.getTime() - 4 * 60000).toISOString(), last_ok: !down,
      last_status: down ? 503 : 200, last_ms: down ? null : 420 + idx * 85, last_error: down ? 'HTTP 503' : null,
      down_since: down ? new Date(now.getTime() - 47 * 60000).toISOString() : null,
      ssl_valid_to: daysAgo(-(idx === 2 ? 9 : 40 + idx * 11), now).toISOString(),
    });

    const top = (list, total) => list.map((x, i) => ({ x, y: Math.round((total / (i + 1.6)) * (0.8 + r() * 0.4)) })).sort((a, b) => b.y - a.y);
    const snap = (kind, data) => db.snapshots.push({ site_id: s.slug, kind, taken_at: now.toISOString(), data });
    snap('top_pages', top(PAGES, s.base * 22));
    snap('top_referrers', top(REFS, s.base * 12));
    snap('search_queries', QUERIES.map((q, i) => ({ query: q, clicks: Math.round((s.base * 3) / (i + 1.4)), impressions: Math.round((s.base * 40) / (i + 1.2)), position: +(3 + i * 1.7 + r()).toFixed(1) })));
    if (s.platform === 'wordpress') {
      const n = [1, 6, 0, 0, 3][idx];
      snap('wordpress', {
        wp_version: idx === 1 ? '6.8.2' : '6.9', core_update: idx === 1 ? '6.9' : null, php_version: idx === 4 ? '7.4.33' : '8.3.12',
        theme: { name: idx === 2 ? 'Kadence Child' : 'Bricks Child', version: '1.0.0' }, active_plugins: 14 + idx * 3,
        plugin_updates: PLUGINS.slice(0, n).map((name, i) => ({ name, current: `3.${i}.0`, new: `3.${i + 1}.0` })), theme_updates: [],
      });
    }
  });

  db.reports_sent.push({ site_id: 'casas-rurales-yeste', period: '2026-09', sent_at: daysAgo(52, now).toISOString(), to_email: 'cliente@example.com' });
  return db;
}
