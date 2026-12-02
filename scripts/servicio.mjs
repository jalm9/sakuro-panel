// Servicio local del panel: levanta el servidor web y lanza los recolectores a su hora.
//   npm start  →  http://127.0.0.1:4321
// Si el ordenador estuvo apagado, al arrancar se pone al día: comprueba la disponibilidad enseguida,
// hace la recogida diaria si hoy aún no se hizo y prepara los informes del mes si faltan.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { all, upsert, mode, DB_PATH } from '../lib/store.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
process.chdir(ROOT);

const PORT = process.env.PORT || '4321';
const TZ = process.env.PANEL_TIMEZONE || 'Europe/Madrid';
const DAILY_HOUR = Number(process.env.DAILY_HOUR ?? 6);     // hora local a partir de la que se hace la recogida diaria
const REPORTS_HOUR = Number(process.env.REPORTS_HOUR ?? 9); // hora local del día 1 para los informes
const UPTIME_EVERY_MS = 15 * 60 * 1000;
const NODE_FLAGS = ['--no-warnings=ExperimentalWarning'];

// Registro en data/logs/AAAA-MM.log, además de la consola.
const LOG_DIR = path.join(ROOT, 'data', 'logs');
fs.mkdirSync(LOG_DIR, { recursive: true });
function log(line) {
  const stamp = new Date().toLocaleString('sv-SE', { timeZone: TZ });
  const text = `${stamp}  ${line}`;
  console.log(text);
  fs.appendFileSync(path.join(LOG_DIR, `${stamp.slice(0, 7)}.log`), text + '\n');
}

function run(label, args, env = {}) {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, [...NODE_FLAGS, ...args], { cwd: ROOT, env: { ...process.env, ...env } });
    const pipe = (stream) => {
      let buf = '';
      stream.on('data', (d) => {
        buf += d;
        const lines = buf.split(/\r?\n/);
        buf = lines.pop();
        lines.filter(Boolean).forEach((l) => log(`[${label}] ${l}`));
      });
      stream.on('end', () => buf && log(`[${label}] ${buf}`));
    };
    pipe(child.stdout);
    pipe(child.stderr);
    child.on('error', (e) => { log(`[${label}] no se pudo lanzar: ${e.message}`); resolve(false); });
    child.on('exit', (code) => resolve(code === 0));
  });
}

// ── Servidor web ────────────────────────────────────────────────────────────
const ENTRY = path.join(ROOT, 'dist', 'server', 'entry.mjs');
let stopping = false;

async function startServer() {
  if (!fs.existsSync(ENTRY)) {
    log('No está compilado: ejecutando npm run build…');
    const astro = path.join(ROOT, 'node_modules', 'astro', 'bin', 'astro.mjs');
    if (!(await run('build', [astro, 'build']))) {
      log('La compilación falló. Revisa el error de arriba.');
      process.exit(1);
    }
  }
  const loop = async () => {
    log(`Panel en http://127.0.0.1:${PORT}`);
    await run('panel', [ENTRY], { HOST: '127.0.0.1', PORT });
    if (stopping) return;
    log('El servidor del panel se ha detenido; se reinicia en 5 s.');
    setTimeout(loop, 5000);
  };
  loop();
}

// ── Tareas programadas ──────────────────────────────────────────────────────
const local = (d = new Date()) => {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23' })
      .formatToParts(d).map((x) => [x.type, x.value]),
  );
  return { date: `${p.year}-${p.month}-${p.day}`, month: `${p.year}-${p.month}`, day: Number(p.day), hour: Number(p.hour) };
};

const JOBS = {
  uptime: {
    due: (last, now) => !last || now - new Date(last.last_run_at) >= UPTIME_EVERY_MS - 30_000,
    steps: [['disponibilidad', 'collectors/uptime.mjs']],
  },
  daily: {
    due: (last, now) => local(now).hour >= DAILY_HOUR && (!last || local(new Date(last.last_run_at)).date !== local(now).date),
    steps: [
      ['pagespeed', 'collectors/pagespeed.mjs'],
      ['wordpress', 'collectors/wordpress.mjs'],
      ['matomo', 'collectors/matomo.mjs'],
      ['umami', 'collectors/umami.mjs'],
      ['search-console', 'collectors/searchconsole.mjs'],
    ],
  },
  reports: {
    // El informe del mes anterior se prepara el día 1 o, si el ordenador estaba apagado, el primer día que se encienda.
    due: (last, now) => (local(now).day > 1 || local(now).hour >= REPORTS_HOUR) && (!last || local(new Date(last.last_run_at)).month !== local(now).month),
    steps: [['informes', 'collectors/reports.mjs']],
  },
};

const running = new Set();

async function tick() {
  const now = new Date();
  const last = Object.fromEntries((await all('job_runs')).map((r) => [r.job, r]));
  for (const [job, def] of Object.entries(JOBS)) {
    if (running.has(job) || !def.due(last[job], now)) continue;
    running.add(job);
    (async () => {
      let ok = true;
      for (const [label, script] of def.steps) ok = (await run(label, [script])) && ok;
      // Se anota aunque falle, para no repetirla cada minuto; el fallo queda en el registro.
      await upsert('job_runs', { job, last_run_at: now.toISOString(), last_ok: ok }, ['job']);
      if (!ok) log(`[${job}] terminó con errores.`);
    })()
      .catch((e) => log(`[${job}] ${e.message}`))
      .finally(() => running.delete(job));
  }
}

// ── Arranque ────────────────────────────────────────────────────────────────
// Una sola copia a la vez: el PID queda en data/servicio.pid (lo usa también inicio-automatico.ps1 -Detener).
const PID_FILE = path.join(ROOT, 'data', 'servicio.pid');
try {
  const other = Number(fs.readFileSync(PID_FILE, 'utf8'));
  if (other && other !== process.pid) {
    process.kill(other, 0); // lanza un error si ese proceso ya no existe
    console.error(`El servicio ya está en marcha (proceso ${other}). Abre http://127.0.0.1:${PORT}`);
    process.exit(1);
  }
} catch {
  /* no hay otra copia */
}
fs.writeFileSync(PID_FILE, String(process.pid));
const cleanup = () => { try { if (fs.readFileSync(PID_FILE, 'utf8') === String(process.pid)) fs.unlinkSync(PID_FILE); } catch {} };
process.on('exit', cleanup);
for (const sig of ['SIGINT', 'SIGTERM', 'SIGBREAK']) process.on(sig, () => { stopping = true; log('Servicio detenido.'); process.exit(0); });

log(`Servicio iniciado (${mode() === 'demo' ? 'modo demo: sin recolectores' : `base de datos en ${path.relative(ROOT, DB_PATH) || DB_PATH}`}).`);
await startServer();
if (mode() !== 'demo') {
  await tick();
  setInterval(() => tick().catch((e) => log(`Error en el programador: ${e.message}`)), 60_000);
}
