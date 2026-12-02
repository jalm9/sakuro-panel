// Alta y edición de webs desde el panel: lectura del formulario, validación y guardado.
import { all, insert, update } from './store.mjs';

export const PLATFORMS = [
  ['wordpress', 'WordPress'],
  ['astro', 'Astro'],
  ['otro', 'Otra'],
];

// Rutas que ya usa el panel bajo /sitios/ y no pueden ser un identificador.
const RESERVED = new Set(['nueva']);

const text = (form, key, max = 200) => String(form.get(key) ?? '').trim().slice(0, max);
const orNull = (v) => (v === '' ? null : v);

/** Propone un identificador a partir del nombre: «Hostel Raíces» → «hostel-raices». */
export function slugify(name) {
  return String(name ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60)
    .replace(/-+$/, '');
}

/** Valores vacíos del formulario de alta. */
export function emptySite() {
  return {
    slug: '', name: '', url: '', client_name: '', client_email: '', platform: 'wordpress',
    matomo_site_id: '', umami_website_id: '', gsc_property: '', wp_token: '', domain_expires: '', report_enabled: false,
  };
}

/** Lo que se pinta en el formulario a partir de una fila de `sites`. */
export function siteToForm(site) {
  const out = emptySite();
  for (const k of Object.keys(out)) {
    if (k === 'report_enabled') out[k] = Boolean(site[k]);
    else out[k] = site[k] == null ? '' : String(site[k]);
  }
  out.domain_expires = out.domain_expires.slice(0, 10);
  return out;
}

function normalizeUrl(raw) {
  if (!raw) return { error: 'Escribe la dirección de la web.' };
  const withScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(raw) ? raw : `https://${raw}`;
  let u;
  try {
    u = new URL(withScheme);
  } catch {
    return { error: 'La dirección no es válida.' };
  }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') return { error: 'La dirección tiene que empezar por https://.' };
  if (!u.hostname.includes('.')) return { error: 'Falta el dominio completo, por ejemplo www.ejemplo.es.' };
  u.hash = '';
  // Sin barra final cuando es la portada, como en el resto del panel.
  return { value: u.pathname === '/' && !u.search ? u.origin : u.toString() };
}

/**
 * Lee y valida el formulario. Devuelve `values` (para volver a pintarlo), `errors` por campo
 * y, si no hay errores, `row` listo para guardar.
 * @param {FormData} form
 * @param {{ editing?: boolean }} [opts]
 */
export function readSiteForm(form, { editing = false } = {}) {
  const values = {
    slug: text(form, 'slug', 60).toLowerCase(),
    name: text(form, 'name', 120),
    url: text(form, 'url', 500),
    client_name: text(form, 'client_name', 120),
    client_email: text(form, 'client_email', 200).toLowerCase(),
    platform: text(form, 'platform', 20),
    matomo_site_id: text(form, 'matomo_site_id', 10),
    umami_website_id: text(form, 'umami_website_id', 100),
    gsc_property: text(form, 'gsc_property', 300),
    wp_token: text(form, 'wp_token', 200),
    domain_expires: text(form, 'domain_expires', 10),
    report_enabled: form.get('report_enabled') === 'on',
  };
  const errors = {};

  if (!values.name) errors.name = 'Escribe un nombre.';

  if (!editing) {
    if (!values.slug) values.slug = slugify(values.name);
    if (!values.slug) errors.slug = 'Escribe un identificador.';
    else if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(values.slug)) errors.slug = 'Solo minúsculas sin acentos, números y guiones; sin guion al principio ni al final.';
    else if (RESERVED.has(values.slug)) errors.slug = `«${values.slug}» está reservado; elige otro.`;
  }

  const url = normalizeUrl(values.url);
  if (url.error) errors.url = url.error;
  else values.url = url.value;

  if (values.client_email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.client_email)) errors.client_email = 'El correo no es válido.';
  if (values.report_enabled && !values.client_email) errors.client_email = 'Para el informe mensual hace falta el correo del cliente.';

  if (values.matomo_site_id && !/^[1-9]\d*$/.test(values.matomo_site_id)) errors.matomo_site_id = 'Es un número: el ID de la web en Matomo (Administración → Webs → Gestionar).';

  if (!PLATFORMS.some(([v]) => v === values.platform)) errors.platform = 'Elige una plataforma.';

  if (values.gsc_property && !/^sc-domain:[a-z0-9.-]+\.[a-z]{2,}$/i.test(values.gsc_property) && !/^https?:\/\/[^\s]+\/$/i.test(values.gsc_property)) {
    errors.gsc_property = 'Usa «sc-domain:ejemplo.es» o la URL exacta de la propiedad terminada en «/».';
  }

  if (values.domain_expires && (!/^\d{4}-\d{2}-\d{2}$/.test(values.domain_expires) || Number.isNaN(Date.parse(values.domain_expires)))) {
    errors.domain_expires = 'La fecha no es válida.';
  }

  if (values.wp_token && values.wp_token.length < 16) errors.wp_token = 'La clave debe tener al menos 16 caracteres.';
  if (values.wp_token && values.platform !== 'wordpress') errors.wp_token = 'La clave solo se usa en webs WordPress.';

  if (Object.keys(errors).length) return { values, errors };

  const row = {
    name: values.name,
    url: values.url,
    client_name: orNull(values.client_name),
    client_email: orNull(values.client_email),
    platform: values.platform,
    matomo_site_id: orNull(values.matomo_site_id),
    umami_website_id: orNull(values.umami_website_id),
    gsc_property: orNull(values.gsc_property),
    domain_expires: orNull(values.domain_expires),
    report_enabled: values.report_enabled,
  };
  if (!editing) row.slug = values.slug;
  // Al editar, una clave vacía conserva la guardada; al cambiar a otra plataforma se borra.
  if (values.wp_token) row.wp_token = values.wp_token;
  else if (!editing || values.platform !== 'wordpress') row.wp_token = null;
  return { values, errors, row };
}

/** Da de alta una web. Devuelve un mensaje de error por campo si el identificador ya existe. */
export async function createSite(row) {
  const [existing] = await all('sites', { eq: { slug: row.slug } });
  if (existing) return { errors: { slug: `Ya hay una web con el identificador «${row.slug}».` } };
  await insert('sites', { ...row, created_at: new Date().toISOString() });
  return { errors: {} };
}

export async function updateSite(slug, row) {
  await update('sites', { slug }, row);
}
