# Sakuro Panel

Panel privado de Sakuro para seguir todas las webs del estudio (disponibilidad, tráfico, SEO,
rendimiento, estado de WordPress) y enviar informes mensuales a los clientes. Todo el texto de la
interfaz, los comentarios y los commits van en español.

## Comandos

- `npm run dev`: panel en http://127.0.0.1:4321 contra la base local `data/panel.db`.
- `npm run demo`: igual pero con datos inventados en memoria (`PANEL_DEMO=true`).
- `npm run build`: comprobar que compila antes de dar algo por terminado.
- `npm start`: servicio local (panel compilado + recolectores programados, `scripts/servicio.mjs`).
- `npm run collect:*` y `npm run reports:monthly`: recolectores sueltos (ver README).

## Estructura

- Todo corre en local: no hay despliegue ni base de datos en la nube.
- `lib/`: código compartido por el panel y los recolectores. `store.mjs` accede a SQLite
  (`node:sqlite`, archivo `data/panel.db`) o a los datos demo; `schema.mjs` es el esquema, que se
  aplica al abrir la base; `queries.mjs` arma lo que pinta cada pantalla; `report.mjs` genera el
  correo del informe.
- `src/`: panel en Astro (salida `server`, adaptador Node, escucha en 127.0.0.1). Sin
  `PANEL_PASSWORD` solo se abre desde el propio equipo.
- `collectors/`: scripts Node que lanza `scripts/servicio.mjs`. `wordpress/`: mu-plugin de estado,
  solo lectura.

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
- No subir `.env`, claves ni la carpeta `data/` (base de datos y registros).
