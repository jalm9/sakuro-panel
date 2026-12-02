// Informe mensual. El día 1 de cada mes prepara el informe del mes anterior de cada web con
// report_enabled y client_email.
//   Por defecto te lo envía a ti (REPORT_REVIEW_EMAIL) para que lo revises; el envío al cliente
//   se hace desde el panel.
//   Con REPORTS_AUTOSEND=true se envía directamente al cliente.
import { all, insert, mode } from '../lib/store.mjs';
import { getSite, monthSummary } from '../lib/queries.mjs';
import { buildReport } from '../lib/report.mjs';
import { sendEmail, mailReady } from '../lib/mail.mjs';
import { prevMonth } from '../lib/format.mjs';

if (mode() === 'demo') {
  console.error('Modo demo (PANEL_DEMO=true): los recolectores no se ejecutan con datos de ejemplo.');
  process.exit(1);
}
if (!mailReady()) {
  console.log('Correo sin configurar (RESEND_API_KEY, MAIL_FROM): no se preparan informes.');
  process.exit(0);
}
const period = process.argv[2] || prevMonth();
const auto = process.env.REPORTS_AUTOSEND === 'true';
if (!auto && !process.env.REPORT_REVIEW_EMAIL) {
  console.error('Define REPORT_REVIEW_EMAIL (tu correo) o REPORTS_AUTOSEND=true.');
  process.exit(1);
}
let failed = 0;
for (const s of await all('sites', { order: ['name', 'asc'] })) {
  if (!s.report_enabled || !s.client_email) continue;
  try {
    const detail = await getSite(s.slug);
    if (detail.sent.some((r) => r.period === period)) {
      console.log(`--   ${s.slug.padEnd(28)} ya enviado`);
      continue;
    }
    const { subject, html } = buildReport({ site: s, summary: monthSummary(detail, period) });
    if (auto) {
      await sendEmail({ to: s.client_email, subject, html });
      await insert('reports_sent', { site_id: s.slug, period, sent_at: new Date().toISOString(), to_email: s.client_email });
    } else {
      await sendEmail({ to: process.env.REPORT_REVIEW_EMAIL, subject: `[Para revisar] ${subject}`, html });
    }
    console.log(`ok   ${s.slug.padEnd(28)} ${auto ? `enviado a ${s.client_email}` : 'enviado para revisar'}`);
  } catch (e) {
    failed++;
    console.error(`FALLO ${s.slug.padEnd(28)} ${e.message}`);
  }
}
process.exitCode = failed ? 1 : 0; // sin process.exit(): en Windows puede romper al cerrar conexiones de fetch
