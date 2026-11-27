const nfInt = new Intl.NumberFormat('es-ES', { maximumFractionDigits: 0, useGrouping: 'always' });

export const num = (n) => (n == null || Number.isNaN(n) ? '—' : nfInt.format(n));
export const dec = (n, d = 1) =>
  n == null || Number.isNaN(n)
    ? '—'
    : new Intl.NumberFormat('es-ES', { minimumFractionDigits: d, maximumFractionDigits: d }).format(n);
export const pct = (n, d = 2) => (n == null ? '—' : `${dec(n, d)} %`);

export const dayKey = (d) => new Date(d).toISOString().slice(0, 10);
export const daysAgo = (n, from = new Date()) => new Date(from.getTime() - n * 86400000);
export const daysUntil = (date, from = new Date()) =>
  date == null ? null : Math.floor((new Date(date).getTime() - from.getTime()) / 86400000);

export function delta(now, prev) {
  if (!prev) return null;
  return ((now - prev) / prev) * 100;
}

export function deltaText(d) {
  if (d == null) return '';
  const sign = d > 0 ? '+' : d < 0 ? '−' : '';
  return `${sign}${dec(Math.abs(d), 0)} %`;
}

export function ago(date, from = new Date()) {
  if (!date) return 'nunca';
  const min = Math.round((from.getTime() - new Date(date).getTime()) / 60000);
  if (min < 1) return 'ahora mismo';
  if (min < 60) return `hace ${min} min`;
  const h = Math.round(min / 60);
  if (h < 24) return `hace ${h} h`;
  const days = Math.round(h / 24);
  return `hace ${days} ${days === 1 ? 'día' : 'días'}`;
}

export function duration(fromDate, to = new Date()) {
  const min = Math.max(1, Math.round((to.getTime() - new Date(fromDate).getTime()) / 60000));
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  if (h < 24) return `${h} h ${min % 60} min`;
  return `${Math.floor(h / 24)} d ${h % 24} h`;
}

export const shortDate = (d) =>
  new Date(d).toLocaleDateString('es-ES', { day: 'numeric', month: 'short', timeZone: 'UTC' });
export const longDate = (d) =>
  new Date(d).toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
export const monthName = (period) => {
  const [y, m] = period.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString('es-ES', { month: 'long', year: 'numeric', timeZone: 'UTC' });
};
export const prevMonth = (from = new Date()) => {
  const d = new Date(Date.UTC(from.getUTCFullYear(), from.getUTCMonth() - 1, 1));
  return d.toISOString().slice(0, 7);
};
export const host = (url) => {
  try {
    return new URL(url).host.replace(/^www\./, '');
  } catch {
    return url;
  }
};
export const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
