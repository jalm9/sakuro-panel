import { defineConfig } from 'astro/config';
import node from '@astrojs/node';

// El panel corre en tu ordenador: servidor Node propio, solo accesible desde este equipo.
export default defineConfig({
  output: 'server',
  adapter: node({ mode: 'standalone' }),
  server: { host: '127.0.0.1', port: 4321 },
  // Nombres con los que se abre el panel en este equipo. Sin esto Astro no se fía de la cabecera
  // Host y rechaza los formularios enviados desde http://127.0.0.1 por «origen cruzado».
  security: { allowedDomains: [{ hostname: '127.0.0.1', protocol: 'http' }, { hostname: 'localhost', protocol: 'http' }] },
});
