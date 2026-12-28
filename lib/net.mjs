// ¿Hay conexión a internet? Sirve para no confundir un corte propio con una caída de las webs.
import net from 'node:net';

const HOSTS = (process.env.ONLINE_HOSTS ?? 'www.google.com,www.cloudflare.com').split(',');

function reach(host, timeout) {
  return new Promise((resolve, reject) => {
    // Por nombre y no por IP: al salir de la suspensión el DNS es lo último en volver.
    const socket = net.connect({ host, port: 443 });
    const timer = setTimeout(() => { socket.destroy(); reject(new Error('sin respuesta')); }, timeout);
    socket.on('connect', () => { clearTimeout(timer); socket.destroy(); resolve(true); });
    socket.on('error', (e) => { clearTimeout(timer); reject(e); });
  });
}

/** Basta con que responda uno de los servidores de referencia. */
export async function online(timeout = 5000) {
  try {
    return await Promise.any(HOSTS.map((h) => reach(h, timeout)));
  } catch {
    return false;
  }
}
