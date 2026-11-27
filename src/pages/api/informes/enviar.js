// Envía al cliente el informe del mes. Solo se dispara al pulsar "Enviar al cliente".
import { getSite, monthSummary } from '../../../../lib/queries.mjs';
import { buildReport } from '../../../../lib/report.mjs';
import { sendEmail } from '../../../../lib/mail.mjs';
import { insert } from '../../../../lib/store.mjs';

export async function POST({ request, redirect }) {
  const form = await request.formData();
  const slug = String(form.get('slug') ?? '');
  const period = String(form.get('mes') ?? '');
  const note = String(form.get('nota') ?? '').slice(0, 4000);
  const back = (params) => redirect(`/informes/${encodeURIComponent(slug)}?${new URLSearchParams({ mes: period, ...params })}`, 303);

  const d = await getSite(slug);
  if (!d || !/^\d{4}-\d{2}$/.test(period)) return new Response('Petición no válida.', { status: 400 });
  if (d.mode === 'demo') return back({ error: 'en modo demo no se envían correos' });
  if (!d.site.client_email) return back({ error: 'la web no tiene correo de cliente' });
  try {
    const { subject, html } = buildReport({ site: d.site, summary: monthSummary(d, period), note });
    await sendEmail({ to: d.site.client_email, subject, html });
    await insert('reports_sent', { site_id: slug, period, sent_at: new Date().toISOString(), to_email: d.site.client_email });
    return back({ enviado: '1' });
  } catch (e) {
    return back({ error: e.message, nota: note });
  }
}
