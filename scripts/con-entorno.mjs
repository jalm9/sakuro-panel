// Lanza un comando con variables de entorno extra, igual en Windows que en macOS/Linux.
//   node scripts/con-entorno.mjs CLAVE=valor -- astro dev
import { spawn } from 'node:child_process';

const sep = process.argv.indexOf('--');
const vars = Object.fromEntries(process.argv.slice(2, sep).map((kv) => kv.split(/=(.*)/s).slice(0, 2)));
const [cmd, ...args] = process.argv.slice(sep + 1);
const child = spawn(cmd, args, { stdio: 'inherit', shell: true, env: { ...process.env, ...vars } });
child.on('exit', (code) => process.exit(code ?? 1));
