// Acceso a datos compartido por el panel y los recolectores.
// Tres modos, elegidos automáticamente:
//   supabase → hay SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY (producción)
//   local    → existe data/local.json (para probar recolectores sin Supabase)
//   demo     → nada configurado: datos de ejemplo generados en memoria
import fs from 'node:fs';
import path from 'node:path';

try {
  process.loadEnvFile(path.join(process.cwd(), '.env'));
} catch {
  /* sin .env: se usan las variables del entorno */
}

const LOCAL = path.join(process.cwd(), 'data', 'local.json');
let _sb;
let _demo;

export function mode() {
  if (process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY) return 'supabase';
  if (fs.existsSync(LOCAL)) return 'local';
  return 'demo';
}

async function sb() {
  if (!_sb) {
    const { createClient } = await import('@supabase/supabase-js');
    _sb = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, {
      auth: { persistSession: false },
    });
  }
  return _sb;
}

async function mem() {
  if (mode() === 'local') return JSON.parse(fs.readFileSync(LOCAL, 'utf8'));
  if (!_demo) {
    const { generateDemo } = await import('./demo.mjs');
    _demo = generateDemo();
  }
  return _demo;
}

function save(db) {
  if (mode() === 'local') fs.writeFileSync(LOCAL, JSON.stringify(db, null, 1));
}

/**
 * Lee filas de una tabla.
 * @param {string} table
 * @param {{eq?: Record<string, any>, gte?: [string, any], order?: [string, 'asc'|'desc'], limit?: number}} [opts]
 */
export async function all(table, { eq = {}, gte, order, limit } = {}) {
  if (mode() === 'supabase') {
    const client = await sb();
    const out = [];
    const page = 1000; // Supabase devuelve como máximo 1000 filas por petición
    for (let from = 0; ; from += page) {
      let q = client.from(table).select('*');
      for (const [k, v] of Object.entries(eq)) q = q.eq(k, v);
      if (gte) q = q.gte(gte[0], gte[1]);
      if (order) q = q.order(order[0], { ascending: order[1] !== 'desc' });
      const to = (limit ? Math.min(from + page, limit) : from + page) - 1;
      const { data, error } = await q.range(from, to);
      if (error) throw new Error(`${table}: ${error.message}`);
      out.push(...data);
      if (data.length < page || (limit && out.length >= limit)) break;
    }
    return out;
  }
  let rows = ((await mem())[table] ?? []).filter((r) =>
    Object.entries(eq).every(([k, v]) => r[k] === v),
  );
  if (gte) rows = rows.filter((r) => r[gte[0]] >= gte[1]);
  if (order) {
    const dir = order[1] === 'desc' ? -1 : 1;
    rows = [...rows].sort((a, b) => (a[order[0]] > b[order[0]] ? dir : a[order[0]] < b[order[0]] ? -dir : 0));
  }
  if (limit) rows = rows.slice(0, limit);
  return rows;
}

export async function insert(table, rows) {
  rows = [].concat(rows);
  if (!rows.length) return;
  if (mode() === 'supabase') {
    const { error } = await (await sb()).from(table).insert(rows);
    if (error) throw new Error(`${table}: ${error.message}`);
    return;
  }
  const db = await mem();
  (db[table] ??= []).push(...rows);
  save(db);
}

/** Actualiza las filas que cumplen `eq` con los valores dados. */
export async function update(table, eq, values) {
  if (mode() === 'supabase') {
    let q = (await sb()).from(table).update(values);
    for (const [k, v] of Object.entries(eq)) q = q.eq(k, v);
    const { error } = await q;
    if (error) throw new Error(`${table}: ${error.message}`);
    return;
  }
  const db = await mem();
  for (const row of db[table] ?? []) {
    if (Object.entries(eq).every(([k, v]) => row[k] === v)) Object.assign(row, values);
  }
  save(db);
}

/** Inserta o actualiza según las columnas clave. */
export async function upsert(table, rows, keys) {
  rows = [].concat(rows);
  if (!rows.length) return;
  if (mode() === 'supabase') {
    const { error } = await (await sb()).from(table).upsert(rows, { onConflict: keys.join(',') });
    if (error) throw new Error(`${table}: ${error.message}`);
    return;
  }
  const db = await mem();
  const list = (db[table] ??= []);
  for (const row of rows) {
    const i = list.findIndex((r) => keys.every((k) => r[k] === row[k]));
    if (i >= 0) list[i] = { ...list[i], ...row };
    else list.push(row);
  }
  save(db);
}
