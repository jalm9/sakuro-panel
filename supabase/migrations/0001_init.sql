-- Esquema del panel. Pégalo en Supabase → SQL Editor y ejecútalo una vez.
-- Todas las tablas tienen RLS activado y ninguna política: solo se accede con la
-- service role key, que usan el panel (en el servidor) y los recolectores.

create table sites (
  slug              text primary key,            -- identificador corto, p. ej. 'hostel-raices'
  name              text not null,
  url               text not null,               -- con https://
  client_name       text,
  client_email      text,                        -- destinatario del informe mensual
  platform          text not null default 'wordpress' check (platform in ('wordpress', 'astro', 'otro')),
  umami_website_id  text,                        -- ID de la web en Umami
  gsc_property      text,                        -- 'sc-domain:ejemplo.es' o 'https://www.ejemplo.es/'
  wp_token          text,                        -- el mismo valor que SAKURO_PANEL_TOKEN en su wp-config.php
  domain_expires    date,                        -- se rellena a mano
  report_enabled    boolean not null default false,
  created_at        timestamptz not null default now()
);

create table site_state (
  site_id       text primary key references sites(slug) on delete cascade,
  last_check_at timestamptz,
  last_ok       boolean,
  last_status   int,
  last_ms       int,
  last_error    text,
  down_since    timestamptz,
  ssl_valid_to  timestamptz
);

create table uptime_checks (
  id          bigint generated always as identity primary key,
  site_id     text not null references sites(slug) on delete cascade,
  checked_at  timestamptz not null default now(),
  ok          boolean not null,
  status_code int,
  response_ms int,
  error       text
);
create index on uptime_checks (site_id, checked_at desc);

create table uptime_daily (
  site_id   text not null references sites(slug) on delete cascade,
  day       date not null,
  checks    int not null,
  ok_checks int not null,
  avg_ms    int,
  primary key (site_id, day)
);

create table pagespeed_runs (
  id             bigint generated always as identity primary key,
  site_id        text not null references sites(slug) on delete cascade,
  run_at         timestamptz not null default now(),
  strategy       text not null check (strategy in ('mobile', 'desktop')),
  performance    int,
  accessibility  int,
  best_practices int,
  seo            int,
  lcp_ms         int,
  cls            real,
  tbt_ms         int,
  field_lcp_ms   int,
  field_inp_ms   int,
  field_cls      real
);
create index on pagespeed_runs (site_id, run_at desc);

create table traffic_daily (
  site_id   text not null references sites(slug) on delete cascade,
  day       date not null,
  visitors  int not null default 0,
  pageviews int not null default 0,
  primary key (site_id, day)
);

create table search_daily (
  site_id     text not null references sites(slug) on delete cascade,
  day         date not null,
  clicks      int not null default 0,
  impressions int not null default 0,
  position    real,
  primary key (site_id, day)
);

-- Última foto de cada tipo: 'top_pages', 'top_referrers', 'search_queries', 'wordpress'
create table snapshots (
  site_id  text not null references sites(slug) on delete cascade,
  kind     text not null,
  taken_at timestamptz not null default now(),
  data     jsonb not null,
  primary key (site_id, kind)
);

create table reports_sent (
  id       bigint generated always as identity primary key,
  site_id  text not null references sites(slug) on delete cascade,
  period   text not null,                         -- 'AAAA-MM'
  sent_at  timestamptz not null default now(),
  to_email text not null
);

alter table sites          enable row level security;
alter table site_state     enable row level security;
alter table uptime_checks  enable row level security;
alter table uptime_daily   enable row level security;
alter table pagespeed_runs enable row level security;
alter table traffic_daily  enable row level security;
alter table search_daily   enable row level security;
alter table snapshots      enable row level security;
alter table reports_sent   enable row level security;

-- Ejemplo para dar de alta una web:
-- insert into sites (slug, name, url, client_name, client_email, platform, report_enabled)
-- values ('mi-web', 'Mi web', 'https://www.ejemplo.es', 'Nombre del cliente', 'cliente@ejemplo.es', 'wordpress', true);
