# Sakuro Panel

Panel privado de Sakuro para seguir todas las webs del estudio (disponibilidad, tráfico, SEO,
rendimiento, estado de WordPress) y enviar informes mensuales a los clientes. Todo el texto de la
interfaz, los comentarios y los commits van en español.

## Comandos

- `npm run dev`: panel en http://localhost:4321. Sin `.env` arranca en modo demo con datos inventados.
- `npm run build`: comprobar que compila antes de dar algo por terminado.
- `npm run collect:*` y `npm run reports:monthly`: recolectores (ver README).

## Estructura

- `lib/`: código compartido por el panel y los recolectores. `store.mjs` decide la fuente de datos
  (Supabase, `data/local.json` o demo); `queries.mjs` arma lo que pinta cada pantalla; `report.mjs`
  genera el correo del informe.
- `src/`: panel en Astro (salida `server`, adaptador de Vercel). Acceso con `PANEL_PASSWORD`.
- `collectors/`: scripts Node que lanza GitHub Actions (`.github/workflows/collect.yml`).
- `supabase/migrations/`: esquema. `wordpress/`: mu-plugin de estado, solo lectura.

## Diseño

Usa el kit de marca de Sakuro, definido en `src/styles/global.css`:
- Tema oscuro único. Neutros teñidos (hue 160) y esmeralda `hsl(160 70% 48%)` para lo que se puede
  pulsar y para el estado correcto.
- Coral `hsl(358 100% 62%)` y ámbar `hsl(26 100% 58%)` (y su degradado) solo como señal: caídas,
  avisos y toques puntuales en el informe.
- Prompt en titulares, Geist en texto, Geist Mono en dominios y cabeceras de tabla. Las fuentes se
  sirven desde el propio proyecto (`@fontsource`), nunca desde Google Fonts.
- Logo en `src/assets/logo.svg`.
- El correo (`lib/report.mjs`) lleva estilos en línea y colores en hexadecimal; los clientes de
  correo no entienden `hsl()` ni variables CSS.

## Reglas

- Los estados nunca se indican solo con color: siempre icono y texto.
- Nada de cifras, testimonios ni datos inventados fuera de `lib/demo.mjs`.
- No subir `.env` ni claves; la service role key de Supabase solo se usa en el servidor.
