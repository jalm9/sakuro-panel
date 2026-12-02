// Esquema de la base de datos local (SQLite, archivo data/panel.db).
// Se aplica solo al abrir la base: todas las sentencias son idempotentes.
// Fechas y horas en texto ISO 8601 (UTC); verdadero/falso como 1/0; «data» como texto JSON.
export const SCHEMA = `
-- Esquema de la base de datos local (SQLite, archivo data/panel.db).
-- Se aplica solo al abrir la base: todas las sentencias son idempotentes.
-- Fechas y horas en texto ISO 8601 (UTC); verdadero/falso como 1/0; «data» como texto JSON.

create table if not exists sites (
  slug              text primary key,            -- identificador corto, p. ej. 'hostel-raices'
  name              text not null,
  url               text not null,               -- con https://
  client_name       text,
  client_email      text,                        -- destinatario del informe mensual
  platform          text not null default 'wordpress' check (platform in ('wordpress', 'astro', 'otro')),
  matomo_site_id    text,                        -- idSite de la web en Matomo
  umami_website_id  text,                        -- ID de la web en Umami
  gsc_property      text,                        -- 'sc-domain:ejemplo.es' o 'https://www.ejemplo.es/'
  wp_token          text,                        -- el mismo valor que SAKURO_PANEL_TOKEN en su wp-config.php
  domain_expires    text,                        -- AAAA-MM-DD, se rellena a mano
  report_enabled    integer not null default 0,
  created_at        text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

create table if not exists site_state (
  site_id       text primary key references sites(slug) on delete cascade,
  last_check_at text,
  last_ok       integer,
  last_status   integer,
  last_ms       integer,
  last_error    text,
  down_since    text,
  ssl_valid_to  text
);

create table if not exists uptime_checks (
  id          integer primary key autoincrement,
  site_id     text not null references sites(slug) on delete cascade,
  checked_at  text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  ok          integer not null,
  status_code integer,
  response_ms integer,
  error       text
);
create index if not exists uptime_checks_site on uptime_checks (site_id, checked_at);

create table if not exists uptime_daily (
  site_id   text not null references sites(slug) on delete cascade,
  day       text not null,
  checks    integer not null,
  ok_checks integer not null,
  avg_ms    integer,
  primary key (site_id, day)
);

create table if not exists pagespeed_runs (
  id             integer primary key autoincrement,
  site_id        text not null references sites(slug) on delete cascade,
  run_at         text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  strategy       text not null check (strategy in ('mobile', 'desktop')),
  performance    integer,
  accessibility  integer,
  best_practices integer,
  seo            integer,
  lcp_ms         integer,
  cls            real,
  tbt_ms         integer,
  field_lcp_ms   integer,
  field_inp_ms   integer,
  field_cls      real
);
create index if not exists pagespeed_runs_site on pagespeed_runs (site_id, run_at);

create table if not exists traffic_daily (
  site_id   text not null references sites(slug) on delete cascade,
  day       text not null,
  visitors  integer not null default 0,
  pageviews integer not null default 0,
  primary key (site_id, day)
);

create table if not exists search_daily (
  site_id     text not null references sites(slug) on delete cascade,
  day         text not null,
  clicks      integer not null default 0,
  impressions integer not null default 0,
  position    real,
  primary key (site_id, day)
);

-- Última foto de cada tipo: 'top_pages', 'top_referrers', 'search_queries', 'wordpress'
create table if not exists snapshots (
  site_id  text not null references sites(slug) on delete cascade,
  kind     text not null,
  taken_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  data     text not null,
  primary key (site_id, kind)
);

create table if not exists reports_sent (
  id       integer primary key autoincrement,
  site_id  text not null references sites(slug) on delete cascade,
  period   text not null,                         -- 'AAAA-MM'
  sent_at  text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  to_email text not null
);

-- Última ejecución de cada tarea programada (la usa scripts/servicio.mjs para ponerse al día).
create table if not exists job_runs (
  job         text primary key,                   -- 'uptime', 'daily', 'reports'
  last_run_at text not null,
  last_ok     integer not null
);
`;

// Columnas añadidas después de crear la base: se añaden si faltan, sin tocar los datos.
export const ADDED_COLUMNS = [
  ['sites', 'matomo_site_id', 'text'],
];
