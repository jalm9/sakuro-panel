// Informe mensual para el cliente: HTML de correo (tablas y estilos en línea).
import { num, pct, deltaText, monthName, esc, host } from './format.mjs';

// Colores del kit Sakuro en hexadecimal (los clientes de correo no entienden hsl() ni variables).
const BG = '#080d0b', CARD = '#101816', INK = '#f0f5f3', SOFT = '#b9cac5', MUTED = '#92aaa2', LINE = '#222f2b', ACCENT = '#25d097';
// Toques cálidos del kit: degradado coral → ámbar. El color de fondo es la alternativa para los
// programas de correo que no pintan degradados.
const CORAL = '#ff3d44', AMBER = '#ff8629';
const WARM = `background-color:${AMBER};background-image:linear-gradient(90deg,${CORAL},${AMBER})`;
const DISPLAY = "'Prompt','Helvetica Neue',Arial,sans-serif", BODY = "'Geist',Helvetica,Arial,sans-serif";

function stat(label, value, note) {
  return `<td style="padding:16px 12px 16px 0;vertical-align:top;width:33%">
    <div style="font-size:13px;color:${MUTED}">${esc(label)}</div>
    <div style="font-family:${DISPLAY};font-size:26px;font-weight:500;color:${INK};line-height:1.3">${esc(value)}</div>
    ${note ? `<div style="font-size:13px;color:${MUTED}">${esc(note)}</div>` : ''}
  </td>`;
}

function list(title, rows, left, right) {
  if (!rows.length) return '';
  return `<h2 style="font-family:${DISPLAY};font-size:16px;font-weight:500;color:${INK};margin:28px 0 8px">${esc(title)}</h2>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse">
    ${rows.map((r) => `<tr>
      <td style="padding:7px 0;border-bottom:1px solid ${LINE};font-size:14px;color:${SOFT}">${esc(left(r))}</td>
      <td align="right" style="padding:7px 0;border-bottom:1px solid ${LINE};font-size:14px;color:${INK};white-space:nowrap">${esc(right(r))}</td>
    </tr>`).join('')}
  </table>`;
}

export function buildReport({ site, summary, note = '', sender = process.env.REPORT_SENDER_NAME || 'Sakuro' }) {
  const mes = monthName(summary.period);
  const vs = (d) => (d == null ? '' : `${deltaText(d)} respecto al mes anterior`);
  const stats = [];
  if (summary.visitors != null) stats.push(stat('Visitantes', num(summary.visitors), vs(summary.visitorsDelta)));
  if (summary.clicks != null) stats.push(stat('Clics desde Google', num(summary.clicks), vs(summary.clicksDelta)));
  if (summary.uptime != null) stats.push(stat('Tiempo en línea', pct(summary.uptime), 'de las comprobaciones del mes'));

  const wp = summary.wp;
  const pending = wp ? (wp.plugin_updates?.length ?? 0) + (wp.theme_updates?.length ?? 0) + (wp.core_update ? 1 : 0) : null;
  const upkeep = wp
    ? `<h2 style="font-family:${DISPLAY};font-size:16px;font-weight:500;color:${INK};margin:28px 0 8px">Mantenimiento</h2>
       <p style="font-size:14px;color:${SOFT};margin:0;line-height:1.6">WordPress ${esc(wp.wp_version)} sobre PHP ${esc(wp.php_version)}.
       ${pending ? `Hay <strong style="color:${AMBER};font-weight:500">${pending} ${pending === 1 ? 'actualización pendiente' : 'actualizaciones pendientes'}</strong> que aplicaremos en la próxima revisión.` : 'Todo está actualizado.'}</p>`
    : '';
  const speed = summary.performance != null
    ? `<p style="font-size:14px;color:${SOFT};margin:20px 0 0;line-height:1.6">Velocidad en móvil según Google PageSpeed: <strong style="color:${INK};font-weight:500">${summary.performance} de 100</strong>.</p>`
    : '';

  const html = `<!doctype html><html lang="es"><head><meta name="color-scheme" content="dark"><meta name="supported-color-schemes" content="dark"></head><body style="margin:0;background:${BG};font-family:${BODY}">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%;background:${CARD};border:1px solid ${LINE};border-radius:12px">
<tr><td style="height:4px;line-height:4px;font-size:0;border-radius:12px 12px 0 0;${WARM}">&nbsp;</td></tr>
<tr><td style="padding:24px 32px;border-bottom:1px solid ${LINE}">
  <span style="font-family:${DISPLAY};font-size:18px;font-weight:500;color:${INK};letter-spacing:-0.01em">${esc(sender)}</span>
</td></tr>
<tr><td style="padding:32px 32px 8px">
  <div style="font-family:'Geist Mono',Menlo,monospace;font-size:13px;color:${ACCENT}">${esc(host(site.url))}</div>
  <h1 style="font-family:${DISPLAY};font-size:28px;font-weight:500;color:${INK};margin:6px 0 0;line-height:1.15;letter-spacing:-0.02em">Tu web en ${esc(mes)}</h1>
  <div style="width:72px;height:3px;line-height:3px;font-size:0;margin-top:14px;border-radius:2px;${WARM}">&nbsp;</div>
  ${note ? `<p style="font-size:15px;color:${SOFT};line-height:1.6;margin:16px 0 0;white-space:pre-line">${esc(note)}</p>` : ''}
</td></tr>
<tr><td style="padding:8px 32px 0">
  ${stats.length ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-top:2px solid ${ACCENT};margin-top:20px"><tr>${stats.join('')}</tr></table>` : ''}
  ${speed}
  ${list('Páginas más vistas', summary.topPages, (r) => r.x, (r) => `${num(r.y)} visitas`)}
  ${list('Búsquedas que traen visitas', summary.queries, (r) => r.query, (r) => `${num(r.clicks)} clics`)}
  ${upkeep}
</td></tr>
<tr><td style="padding:28px 32px 32px">
  <p style="font-size:13px;color:${MUTED};margin:0;line-height:1.6;border-top:1px solid ${LINE};padding-top:16px">Informe preparado por ${esc(sender)}. Responde a este correo si quieres comentar algún dato.</p>
</td></tr>
</table></td></tr></table></body></html>`;

  return { subject: `${site.name}: informe de ${mes}`, html };
}
