# Sakuro Panel

Panel privado para ver de un vistazo todas las webs que mantienes: si responden, cuánto tráfico
tienen, cómo rinden, qué hay que actualizar en WordPress y cuándo caducan SSL y dominio. Desde la
ficha de cada web se prepara y envía el informe mensual al cliente.

## Puesta en marcha

Todo corre en tu ordenador: la base de datos es un archivo (`data/panel.db`, SQLite) y el panel
solo se abre desde este equipo. Hace falta Node 22.13 o posterior.

```powershell
npm install
npm start
```

Abre http://127.0.0.1:4321. La primera vez compila el panel y crea la base de datos vacía.
`npm start` deja en marcha el **servicio**: sirve el panel y lanza los recolectores a su hora.
Para que arranque solo al iniciar sesión en Windows, sin ventana:

```powershell
npm run inicio:instalar
```

(`npm run inicio:quitar` lo deshace y detiene el servicio.) El registro de lo que hace queda en
`data/logs/`.

Para ver el panel con datos inventados sin tocar tu base de datos: `npm run demo`.

## Cómo está montado

```
Webs de clientes ──► Recolectores (Node) ──► data/panel.db (SQLite) ──► Panel (Astro, 127.0.0.1)
                                                                          └─► Informe por correo (Resend)
```

| Qué | De dónde sale | Cuándo | Script |
|---|---|---|---|
| Disponibilidad, tiempo de respuesta, SSL | Petición directa a cada web | cada 15 min | `collectors/uptime.mjs` |
| Rendimiento y Core Web Vitals | Google PageSpeed Insights | a diario desde las 6:00 | `collectors/pagespeed.mjs` |
| Versiones y actualizaciones | Plugin `wordpress/sakuro-panel-status.php` | a diario | `collectors/wordpress.mjs` |
| Visitas, páginas, orígenes | Matomo en tu hosting (o Umami) | a diario | `collectors/matomo.mjs` |
| Clics, impresiones, búsquedas | Google Search Console | a diario | `collectors/searchconsole.mjs` |
| Informe mensual | Lo anterior | día 1 desde las 9:00 | `collectors/reports.mjs` |

Los recolectores solo funcionan con el ordenador encendido. Al encenderlo, el servicio se pone al
día: comprueba la disponibilidad enseguida, hace la recogida diaria si hoy aún no se hizo y
prepara los informes del mes si faltan. Las horas se cambian con `DAILY_HOUR` y `REPORTS_HOUR`.
Cada recolector también se puede lanzar a mano (`npm run collect:uptime`, etc.).

Carpetas: `lib/` (datos, esquema, consultas e informe, compartidos por panel y recolectores),
`src/` (panel), `collectors/`, `scripts/` (servicio y arranque automático), `wordpress/`.

## Conectar las fuentes

Cada paso es independiente: el panel muestra «—» o un aviso donde falte una fuente. Las claves van
en un `.env` (copia `.env.example`); reinicia el servicio después de cambiarlo.

1. **Da de alta las webs** con «Añadir web». Con nombre y dirección ya funciona la disponibilidad.
   El resto de datos (Umami, Search Console, clave de WordPress, caducidad del dominio) se
   completa en «Editar datos», desde la ficha de cada web.
2. **PageSpeed.** Crea una clave de API de PageSpeed Insights en Google Cloud Console →
   `PAGESPEED_API_KEY`. Prueba con `npm run collect:pagespeed`.
3. **Analítica (Matomo).** Ver «Instalar Matomo» más abajo. Cuando esté, pon en el `.env`
   `MATOMO_URL` y `MATOMO_TOKEN`, guarda el ID de cada web en «Editar datos» y prueba con
   `npm run collect:matomo`. (Si algún día usas Umami en su lugar, el panel también lo soporta:
   `UMAMI_URL`, `UMAMI_API_KEY` y el ID de Umami de cada web.)
4. **Search Console.** Crea una cuenta de servicio en Google Cloud, activa la «Google Search
   Console API», añade el correo de la cuenta de servicio como usuario en cada propiedad y pega el
   JSON en `GOOGLE_SERVICE_ACCOUNT_JSON`. En cada web, la propiedad es `sc-domain:ejemplo.es` o la
   URL exacta de la propiedad.
5. **WordPress.** Copia `wordpress/sakuro-panel-status.php` a `wp-content/mu-plugins/` de cada web,
   define `SAKURO_PANEL_TOKEN` en su `wp-config.php` (una clave distinta por web; el botón
   «Generar» de «Editar datos» te da una) y guarda la misma clave en el panel. El plugin solo lee;
   no cambia nada en la web.
6. **Correo (Resend).** Verifica tu dominio en Resend → `RESEND_API_KEY` y `MAIL_FROM`. Con
   `ALERT_EMAIL` recibes un aviso cuando una web cae y otro cuando vuelve.

## Instalar Matomo

Matomo es analítica de código abierto en PHP y MySQL: se instala en tu hosting, sirve para todas
las webs sin límite y los datos se quedan en tu servidor.

1. **Subdominio.** En el panel del hosting crea uno, p. ej. `stats.tudominio.es`, con su
   certificado SSL (Let's Encrypt).
2. **Base de datos.** Crea una base de datos MySQL/MariaDB y un usuario con todos los permisos
   sobre ella. Apunta el servidor, el nombre, el usuario y la contraseña.
3. **Archivos.** Descarga la última versión desde matomo.org (Download), súbela al directorio del
   subdominio y descomprímela, de forma que `index.php` quede en la raíz del subdominio.
4. **Instalador.** Abre `https://stats.tudominio.es` y sigue los pasos: comprobación del sistema,
   datos de la base de datos, tu usuario administrador y la primera web.
5. **Privacidad.** En Administración → Privacidad → Anonimizar datos, anonimiza al menos 2 bytes
   de la IP. Y en el código de seguimiento de cada web añade `_paq.push(['disableCookies']);` antes
   de `trackPageView`: así Matomo no guarda nada en el navegador del visitante y normalmente no hace
   falta pedir consentimiento por la analítica (revísalo con tu texto legal).
6. **Archivado.** Para que los informes estén al día sin depender de las visitas, crea una tarea
   cron en el hosting cada hora: `php /ruta/a/matomo/console core:archive --url=https://stats.tudominio.es`
   y desactiva después el archivado desde el navegador (Administración → Sistema → Configuración
   general). Si tu hosting no tiene cron, déjalo como está: funciona, pero los informes son más lentos.
7. **Cada web.** En Administración → Webs → Gestionar → «Añadir una web». La columna «ID» es el
   número que va en el panel. El código de seguimiento está en Administración → Webs → Código de
   seguimiento: pégalo en el `<head>` (en WordPress, con el plugin «Connect Matomo» o en la cabecera
   del tema).
8. **Token para el panel.** En tu usuario → Ajustes personales → Seguridad → Tokens de
   autenticación → «Crear nuevo token». Se muestra una sola vez: cópialo a `MATOMO_TOKEN`. Puede
   ser «solo peticiones seguras (POST)», que es como lo usa el panel.

## Copia de seguridad

Todo el historial está en `data/panel.db` (y sus archivos `-wal` y `-shm` mientras el servicio
está en marcha). Para copiarlo con el servicio parado, copia la carpeta `data/`; en marcha, usa
`sqlite3 data/panel.db ".backup copia.db"` o detén antes el servicio. La carpeta no se sube a git.

## Informes a clientes

- En la ficha de una web con `client_email`, «Preparar informe» abre la vista previa del correo.
  Puedes añadir una nota personal. No sale nada hasta que pulsas «Enviar al cliente».
- El día 1, `collectors/reports.mjs` te manda a ti (`REPORT_REVIEW_EMAIL`) el informe de cada web
  con `report_enabled`. Si prefieres que salga directo al cliente, pon `REPORTS_AUTOSEND=true`.
- Las «páginas más vistas» y las «búsquedas» del informe son las de los últimos 30 días en el
  momento de generarlo, no las del mes natural exacto. Enviándolo el día 1 coinciden casi del todo.

## Estado de las pruebas

Comprobado en local: compilación, las pantallas con datos de ejemplo y con la base de datos local,
alta y edición de webs, el servicio con sus tareas programadas el recolector de disponibilidad
contra webs reales, Search Console con una web real y Matomo contra un servidor simulado.

Sin probar contra el servicio real (hacen falta tus cuentas): la respuesta real de PageSpeed,
Matomo y Umami, el envío con Resend y el plugin dentro de un WordPress. Conviene activarlos
de uno en uno siguiendo el orden de arriba.

## Límites conocidos

- Solo recoge datos con el ordenador encendido y con internet (sin conexión, las tareas esperan y no
  se anotan caídas; si falla algo de la recogida diaria, se reintenta cada hora hasta tres veces). La
  disponibilidad es orientativa, no un monitor al segundo, y no avisará de una caída que ocurra con el
  equipo apagado.
- La caducidad del dominio se anota a mano en «Editar datos».
- Las webs no se pueden borrar desde el panel (borrarla elimina todo su historial).
- El panel solo escucha en 127.0.0.1. Si algún día se quiere abrir a otros equipos, hay que poner
  `PANEL_PASSWORD` y cambiar `HOST`; para que entren clientes haría falta un sistema de usuarios.
