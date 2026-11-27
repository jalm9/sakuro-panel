# Sakuro Panel

Panel privado para ver de un vistazo todas las webs que mantienes: si responden, cuánto tráfico
tienen, cómo rinden, qué hay que actualizar en WordPress y cuándo caducan SSL y dominio. Desde la
ficha de cada web se prepara y envía el informe mensual al cliente.

## Probarlo en dos minutos

```bash
npm install
npm run dev
```

Abre http://localhost:4321. Sin configurar nada arranca con datos de ejemplo (cifras inventadas).

## Cómo está montado

```
Webs de clientes ──► Recolectores (Node, GitHub Actions) ──► Supabase ──► Panel (Astro en Vercel)
                                                                              └─► Informe por correo (Resend)
```

| Qué | De dónde sale | Frecuencia | Script |
|---|---|---|---|
| Disponibilidad, tiempo de respuesta, SSL | Petición directa a cada web | 15 min | `collectors/uptime.mjs` |
| Rendimiento y Core Web Vitals | Google PageSpeed Insights | diaria | `collectors/pagespeed.mjs` |
| Visitas, páginas, orígenes | Umami (sin cookies) | diaria | `collectors/umami.mjs` |
| Clics, impresiones, búsquedas | Google Search Console | diaria | `collectors/searchconsole.mjs` |
| Versiones y actualizaciones | Plugin `wordpress/sakuro-panel-status.php` | diaria | `collectors/wordpress.mjs` |
| Informe mensual | Lo anterior | día 1 | `collectors/reports.mjs` |

Carpetas: `lib/` (datos, consultas e informe, compartidos por panel y recolectores), `src/` (panel),
`collectors/`, `supabase/migrations/`, `wordpress/`, `.github/workflows/`.

## Puesta en marcha

Cada paso es independiente: el panel muestra «—» o un aviso donde falte una fuente.

1. **Supabase.** Crea un proyecto, pega `supabase/migrations/0001_init.sql` en el SQL Editor y
   ejecútalo. Copia `.env.example` a `.env` y rellena `SUPABASE_URL` y `SUPABASE_SERVICE_ROLE_KEY`.
2. **Da de alta las webs** desde el panel con «Añadir web» (o en la tabla `sites` de Supabase).
   Con nombre y dirección ya funciona la disponibilidad: `npm run collect:uptime`. El resto de
   datos (Umami, Search Console, clave de WordPress, caducidad del dominio) se completa después
   en «Editar datos», desde la ficha de cada web.
3. **PageSpeed.** Crea una clave de API de PageSpeed Insights en Google Cloud Console →
   `PAGESPEED_API_KEY`. Prueba con `npm run collect:pagespeed`.
4. **Analítica (Umami).** Hoy las webs no tienen analítica. Umami es de código abierto, no usa
   cookies (no añade nada al banner de consentimiento) y una sola instalación sirve para todas las
   webs. Despliégalo (su documentación tiene guía para Vercel con una base de datos Postgres), crea
   una web por cada sitio, pega su script en cada una y guarda el ID en `umami_website_id`. Crea
   una API key en Settings → API keys → `UMAMI_URL` y `UMAMI_API_KEY`.
5. **Search Console.** Crea una cuenta de servicio en Google Cloud, activa la «Google Search
   Console API», añade el correo de la cuenta de servicio como usuario en cada propiedad y pega el
   JSON en `GOOGLE_SERVICE_ACCOUNT_JSON`. En cada web, `gsc_property` es `sc-domain:ejemplo.es` o
   la URL exacta de la propiedad.
6. **WordPress.** Copia `wordpress/sakuro-panel-status.php` a `wp-content/mu-plugins/` de cada web,
   define `SAKURO_PANEL_TOKEN` en su `wp-config.php` (una clave distinta por web) y guarda la misma
   clave en `wp_token`. El plugin solo lee; no cambia nada en la web.
7. **Correo (Resend).** Verifica tu dominio en Resend → `RESEND_API_KEY` y `MAIL_FROM`. Con
   `ALERT_EMAIL` recibes un aviso cuando una web cae y otro cuando vuelve.
8. **Automatizar.** Sube el proyecto a un repositorio privado de GitHub y añade las variables de
   `.env` como secretos de Actions. `.github/workflows/collect.yml` ejecuta los recolectores.
9. **Publicar el panel.** Importa el repositorio en Vercel y añade `PANEL_PASSWORD`,
   `SESSION_SECRET`, las dos de Supabase y las de correo. Sin `PANEL_PASSWORD` el panel no abre
   en producción.

## Informes a clientes

- En la ficha de una web con `client_email`, «Preparar informe» abre la vista previa del correo.
  Puedes añadir una nota personal. No sale nada hasta que pulsas «Enviar al cliente».
- El día 1, `collectors/reports.mjs` te manda a ti (`REPORT_REVIEW_EMAIL`) el informe de cada web
  con `report_enabled`. Si prefieres que salga directo al cliente, pon `REPORTS_AUTOSEND=true`.
- Las «páginas más vistas» y las «búsquedas» del informe son las de los últimos 30 días en el
  momento de generarlo, no las del mes natural exacto. Enviándolo el día 1 coinciden casi del todo.

## Probar recolectores sin Supabase

Copia `data/sites.example.json` a `data/local.json`, pon tus webs y ejecuta los `npm run collect:*`.
Los resultados se guardan en ese archivo y el panel los muestra en «modo local».

## Estado de las pruebas

Comprobado en local: compilación, las tres pantallas con datos de ejemplo, acceso con contraseña,
y los recolectores de disponibilidad, PageSpeed, Umami y WordPress contra un servidor simulado.

Sin probar contra el servicio real (hacen falta tus cuentas): lectura y escritura en Supabase,
la respuesta real de PageSpeed y Umami, Search Console, el envío con Resend y el plugin dentro de
un WordPress. Conviene activarlos de uno en uno siguiendo el orden de arriba.

## Límites conocidos

- GitHub Actions puede retrasar varios minutos las tareas programadas: la disponibilidad es
  orientativa, no un monitor al segundo.
- La caducidad del dominio se anota a mano en «Editar datos».
- Las webs no se pueden borrar desde el panel (borrarla elimina todo su historial): se hace en
  Supabase.
- El acceso es una única contraseña. Si más adelante los clientes entran a ver su web, hay que
  pasar a usuarios (Supabase Auth).
- El plan gratuito (Hobby) de Vercel es solo para uso personal no comercial; para un panel de
  estudio corresponde el plan Pro u otro alojamiento de Node.
