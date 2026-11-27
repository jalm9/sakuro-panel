// Envío de correo con Resend (https://resend.com). Requiere RESEND_API_KEY y MAIL_FROM.
export const mailReady = () => Boolean(process.env.RESEND_API_KEY && process.env.MAIL_FROM);

export async function sendEmail({ to, subject, html, replyTo = process.env.MAIL_REPLY_TO }) {
  if (!mailReady()) throw new Error('Falta configurar RESEND_API_KEY y MAIL_FROM');
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: process.env.MAIL_FROM, to: [].concat(to), subject, html, reply_to: replyTo || undefined }),
  });
  if (!res.ok) throw new Error(`Resend respondió ${res.status}: ${await res.text()}`);
  return res.json();
}
