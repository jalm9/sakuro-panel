// Acceso a datos compartido por el panel y los recolectores.
// Dos modos:
//   sqlite → lo normal: base de datos local en data/panel.db (se crea sola la primera vez)
//   demo   → PANEL_DEMO=true: datos de ejemplo generados en memoria, no se guarda nada
import fs from 'node:fs';
import path from 'node:path';
import { SCHEMA, ADDED_COLUMNS } from './schema.mjs';

try {
  process.loadEnvFile(path.join(process.cwd(), '.env'));
} catch {
  /* sin .env: se usan las variables del entorno */
}

const DATA_DIR = path.join(process.cwd(), 'data');
export const DB_PATH = process.env.PANEL_DB ?? path.join(DATA_DIR, 'panel.db');

// Columnas que en SQLite se guardan como 1/0 o como texto JSON y se devuelven convertidas.
const BOOL = new Set(['ok', 'last_ok', 'report_enabled']);
const JSON_COLS = new Set(['data']);

let _db;
let _demo;

export function mode() {
  return process.env.PANEL_DEMO === 'true' ? 'demo' : 'sqlite';
}

async function db() {
  if (!_db) {
    // node:sqlite viene con Node 22.5+; se carga aquí para que el modo demo no lo necesite.
    const { DatabaseSync } = await import('node:sqlite');
    fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
    _db = new DatabaseSync(DB_PATH);
    // WAL deja que el panel lea mientras un recolector escribe; busy_timeout espera en vez de fallar.
    _db.exec('pragma journal_mode = wal; pragma busy_timeout = 5000; pragma foreign_keys = on;');
    _db.exec(SCHEMA);
    for (const [table, col, type] of ADDED_COLUMNS) {
      const cols = _db.prepare(`pragma table_info(${id(table)})`).all().map((c) => c.name);
      if (!cols.includes(col)) _db.exec(`alter table ${id(table)} add column ${id(col)} ${type}`);
    }
  }
  return _db;
}

async function mem() {
  if (!_demo) {
    const { generateDemo } = await import('./demo.mjs');
    _demo = generateDemo();
  }
  return _demo;
}

const id = (name) => {
  if (!/^[a-z_][a-z0-9_]*$/.test(name)) throw new Error(`Nombre no válido: ${name}`);
  return `"${name}"`;
};
const toDb = (v) => (typeof v === 'boolean' ? (v ? 1 : 0) : v !== null && typeof v === 'object' ? JSON.stringify(v) : v ?? null);
function fromDb(row) {
  const out = { ...row };
  for (const k of Object.keys(out)) {
    if (BOOL.has(k) && out[k] != null) out[k] = Boolean(out[k]);
    else if (JSON_COLS.has(k) && typeof out[k] === 'string') out[k] = JSON.parse(out[k]);
  }
  return out;
}
function where(eq, gte) {
  const parts = [], params = [];
  for (const [k, v] of Object.entries(eq)) { parts.push(`${id(k)} = ?`); params.push(toDb(v)); }
  if (gte) { parts.push(`${id(gte[0])} >= ?`); params.push(toDb(gte[1])); }
  return { sql: parts.length ? ` where ${parts.join(' and ')}` : '', params };
}

/**
 * Lee filas de una tabla.
 * @param {string} table
 * @param {{eq?: Record<string, any>, gte?: [string, any], order?: [string, 'asc'|'desc'], limit?: number}} [opts]
 */
export async function all(table, { eq = {}, gte, order, limit } = {}) {
  if (mode() === 'sqlite') {
    const w = where(eq, gte);
    let sql = `select * from ${id(table)}${w.sql}`;
    if (order) sql += ` order by ${id(order[0])} ${order[1] === 'desc' ? 'desc' : 'asc'}`;
    if (limit) sql += ` limit ${Number(limit)}`;
    return (await db()).prepare(sql).all(...w.params).map(fromDb);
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

function insertSql(table, row, conflict = '') {
  const cols = Object.keys(row);
  return {
    sql: `insert into ${id(table)} (${cols.map(id).join(', ')}) values (${cols.map(() => '?').join(', ')})${conflict}`,
    params: cols.map((c) => toDb(row[c])),
  };
}

function transaction(d, fn) {
  d.exec('begin');
  try {
    fn();
    d.exec('commit');
  } catch (e) {
    d.exec('rollback');
    throw e;
  }
}

export async function insert(table, rows) {
  rows = [].concat(rows);
  if (!rows.length) return;
  if (mode() === 'sqlite') {
    const d = await db();
    transaction(d, () => {
      for (const row of rows) {
        const q = insertSql(table, row);
        d.prepare(q.sql).run(...q.params);
      }
    });
    return;
  }
  (await mem())[table] ??= [];
  (await mem())[table].push(...rows);
}

/** Actualiza las filas que cumplen `eq` con los valores dados. */
export async function update(table, eq, values) {
  if (mode() === 'sqlite') {
    const cols = Object.keys(values);
    if (!cols.length) return;
    const w = where(eq);
    (await db())
      .prepare(`update ${id(table)} set ${cols.map((c) => `${id(c)} = ?`).join(', ')}${w.sql}`)
      .run(...cols.map((c) => toDb(values[c])), ...w.params);
    return;
  }
  for (const row of (await mem())[table] ?? []) {
    if (Object.entries(eq).every(([k, v]) => row[k] === v)) Object.assign(row, values);
  }
}

/** Inserta o actualiza según las columnas clave. */
export async function upsert(table, rows, keys) {
  rows = [].concat(rows);
  if (!rows.length) return;
  if (mode() === 'sqlite') {
    const d = await db();
    transaction(d, () => {
      for (const row of rows) {
        const rest = Object.keys(row).filter((c) => !keys.includes(c));
        const set = rest.length ? `do update set ${rest.map((c) => `${id(c)} = excluded.${id(c)}`).join(', ')}` : 'do nothing';
        const q = insertSql(table, row, ` on conflict (${keys.map(id).join(', ')}) ${set}`);
        d.prepare(q.sql).run(...q.params);
      }
    });
    return;
  }
  const list = ((await mem())[table] ??= []);
  for (const row of rows) {
    const i = list.findIndex((r) => keys.every((k) => r[k] === row[k]));
    if (i >= 0) list[i] = { ...list[i], ...row };
    else list.push(row);
  }
}
