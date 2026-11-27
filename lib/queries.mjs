// Consultas del panel: combinan las tablas en lo que cada pantalla necesita.
import { all, mode } from './store.mjs';
import { dayKey, daysAgo, daysUntil, delta, duration } from './format.mjs';

const sum = (rows, key) => rows.reduce((a, r) => a + (r[key] ?? 0), 0);
const bySite = (rows) => {
  const m = new Map();
  for (const r of rows) (m.get(r.site_id) ?? m.set(r.site_id, []).get(r.site_id)).push(r);
  return m;
};
const ORDER = { crit: 0, warn: 1, info: 2 };

function uptimePct(rows) {
  const checks = sum(rows, 'checks');
  return checks ? (sum(rows, 'ok_checks') / checks) * 100 : null;
}

/** Avisos de una web, ordenados de más a menos grave. */
export function issuesFor({ site, state, wp, mobile, now = new Date() }) {
  const out = [];
  if (state && state.last_ok === false) {
    out.push({ level: 'crit', text: `Caída desde hace ${duration(state.down_since ?? state.last_check_at, now)} (${state.last_error ?? 'sin respuesta'})` });
  }
  if (state?.last_check_at && now - new Date(state.last_check_at) > 2 * 3600000) {
    out.push({ level: 'warn', text: 'Sin comprobaciones de disponibilidad en las últimas 2 horas' });
  }
  const ssl = daysUntil(state?.ssl_valid_to, now);
  if (ssl != null && ssl < 0) out.push({ level: 'crit', text: 'El certificado SSL ha caducado' });
  else if (ssl != null && ssl <= 14) out.push({ level: 'warn', text: `El certificado SSL caduca en ${ssl} días` });
  const dom = daysUntil(site.domain_expires, now);
  if (dom != null && dom <= 30) out.push({ level: dom <= 7 ? 'crit' : 'warn', text: `El dominio caduca en ${dom} días` });
  if (wp?.core_update) out.push({ level: 'warn', text: `WordPress ${wp.core_update} disponible (instalada ${wp.wp_version})` });
  const updates = (wp?.plugin_updates?.length ?? 0) + (wp?.theme_updates?.length ?? 0);
  if (updates >= 5) out.push({ level: 'warn', text: `${updates} actualizaciones pendientes` });
  else if (updates > 0) out.push({ level: 'info', text: `${updates} ${updates === 1 ? 'actualización pendiente' : 'actualizaciones pendientes'}` });
  if (wp?.php_version && parseFloat(wp.php_version) < 8.1) out.push({ level: 'warn', text: `PHP ${wp.php_version} ya no recibe parches de seguridad` });
  if (mobile && mobile.performance < 50) out.push({ level: 'warn', text: `PageSpeed móvil en ${mobile.performance}` });
  return out.sort((a, b) => ORDER[a.level] - ORDER[b.level]);
}

function latestRuns(runs) {
  const out = {};
  for (const r of runs) if (!out[r.strategy] || r.run_at > out[r.strategy].run_at) out[r.strategy] = r;
  return out;
}

export async function getOverview(now = new Date()) {
  const d30 = dayKey(daysAgo(29, now));
  const d60 = dayKey(daysAgo(59, now));
  const [sites, states, uptime, traffic, runs, snaps] = await Promise.all([
    all('sites', { order: ['name', 'asc'] }),
    all('site_state', { order: ['site_id', 'asc'] }),
    all('uptime_daily', { gte: ['day', d30], order: ['day', 'asc'] }),
    all('traffic_daily', { gte: ['day', d60], order: ['day', 'asc'] }),
    all('pagespeed_runs', { gte: ['run_at', daysAgo(7, now).toISOString()], order: ['run_at', 'asc'] }),
    all('snapshots', { eq: { kind: 'wordpress' }, order: ['site_id', 'asc'] }),
  ]);
  const stateOf = new Map(states.map((s) => [s.site_id, s]));
  const wpOf = new Map(snaps.map((s) => [s.site_id, s.data]));
  const up = bySite(uptime), tr = bySite(traffic), ps = bySite(runs);

  const rows = sites.map((site) => {
    const state = stateOf.get(site.slug);
    const wp = wpOf.get(site.slug);
    const t = tr.get(site.slug) ?? [];
    const cur = t.filter((r) => r.day >= d30);
    const prev = t.filter((r) => r.day < d30);
    const mobile = latestRuns(ps.get(site.slug) ?? []).mobile;
    const issues = issuesFor({ site, state, wp, mobile, now });
    return {
      site, state, wp, mobile, issues,
      level: issues[0]?.level === 'info' ? 'ok' : issues[0]?.level ?? 'ok',
      uptime30: uptimePct(up.get(site.slug) ?? []),
      visitors30: t.length ? sum(cur, 'visitors') : null,
      visitorsDelta: prev.length >= 25 ? delta(sum(cur, 'visitors'), sum(prev, 'visitors')) : null,
      spark: cur.map((r) => r.visitors),
      sslDays: daysUntil(state?.ssl_valid_to, now),
      updates: wp ? (wp.plugin_updates?.length ?? 0) + (wp.theme_updates?.length ?? 0) + (wp.core_update ? 1 : 0) : null,
    };
  });
  rows.sort((a, b) => (ORDER[a.level] ?? 3) - (ORDER[b.level] ?? 3) || a.site.name.localeCompare(b.site.name, 'es'));
  return { mode: mode(), rows, now };
}

export async function getSite(slug, now = new Date()) {
  const [site] = await all('sites', { eq: { slug } });
  if (!site) return null;
  const d90 = dayKey(daysAgo(89, now));
  const q = (table, col, since) => all(table, { eq: { site_id: slug }, gte: [col, since], order: [col, 'asc'] });
  const [states, uptime, traffic, search, runs, snaps, sent] = await Promise.all([
    all('site_state', { eq: { site_id: slug } }),
    q('uptime_daily', 'day', d90),
    q('traffic_daily', 'day', d90),
    q('search_daily', 'day', d90),
    q('pagespeed_runs', 'run_at', daysAgo(30, now).toISOString()),
    all('snapshots', { eq: { site_id: slug } }),
    all('reports_sent', { eq: { site_id: slug }, order: ['sent_at', 'desc'] }),
  ]);
  const snap = Object.fromEntries(snaps.map((s) => [s.kind, s]));
  const latest = latestRuns(runs);
  const state = states[0];
  const wp = snap.wordpress?.data;
  return {
    mode: mode(), now, site, state, wp, wpTakenAt: snap.wordpress?.taken_at,
    issues: issuesFor({ site, state, wp, mobile: latest.mobile, now }),
    uptime, traffic, search, runs, latest,
    uptime30: uptimePct(uptime.slice(-30)), uptime90: uptimePct(uptime),
    topPages: snap.top_pages?.data ?? [], topReferrers: snap.top_referrers?.data ?? [], queries: snap.search_queries?.data ?? [],
    sent,
  };
}

/** Resumen de un mes natural (period = 'AAAA-MM') para el informe al cliente. */
export function monthSummary(detail, period) {
  const [y, m] = period.split('-').map(Number);
  const prev = new Date(Date.UTC(y, m - 2, 1)).toISOString().slice(0, 7);
  const inMonth = (rows, p) => rows.filter((r) => r.day.startsWith(p));
  const t = inMonth(detail.traffic, period), tp = inMonth(detail.traffic, prev);
  const s = inMonth(detail.search, period), sp = inMonth(detail.search, prev);
  const u = inMonth(detail.uptime, period);
  const full = (rows) => rows.length >= 27;
  return {
    period,
    visitors: t.length ? sum(t, 'visitors') : null,
    pageviews: t.length ? sum(t, 'pageviews') : null,
    visitorsDelta: full(tp) ? delta(sum(t, 'visitors'), sum(tp, 'visitors')) : null,
    clicks: s.length ? sum(s, 'clicks') : null,
    impressions: s.length ? sum(s, 'impressions') : null,
    clicksDelta: full(sp) ? delta(sum(s, 'clicks'), sum(sp, 'clicks')) : null,
    uptime: uptimePct(u),
    performance: detail.latest.mobile?.performance ?? null,
    topPages: detail.topPages.slice(0, 5),
    queries: detail.queries.slice(0, 5),
    wp: detail.wp ?? null,
    complete: full(t) || full(u),
  };
}
