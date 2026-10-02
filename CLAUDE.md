# SETTA: contexto para Claude Code

Lee `docs/CLAUDE_HANDOFF.md` antes de cambiar flujos de producto, datos o despliegue. Este archivo y el código son el traspaso del trabajo hecho en ChatGPT; el historial de la conversación no se importa automáticamente.

## Fuente de verdad

- Repositorio privado: `bernymoncayo-a11y/setta-app`.
- Rama de producción y de desarrollo actual: `source-migration`. La rama predeterminada `main` puede estar atrasada. Confirma la rama antes de editar o publicar.
- Producción: `https://setta-app.setta-bernymoncayo.workers.dev/`.
- `public/app.js`: interfaz y estado en JavaScript sin framework; `public/styles.css`: diseño móvil/PWA; `public/service-worker.js`: caché; `src/worker.js`: API de Cloudflare; `migrations/`: esquema D1.
- `recovery/sites-production/` conserva una captura de la demo anterior. La demo en ChatGPT Sites debe seguir disponible como respaldo.

## Cómo trabajar

- Habla con Bernardo en español, de forma directa. Prioriza una interfaz fluida en iPhone, con foco y contenido visibles en cada paso.
- Conserva la separación por `user_id`. Nunca pongas perfiles, sesiones, molestias, credenciales, tokens o exportaciones de chats en Git.
- Preserva el borrador de entrenamiento al cambiar de pantalla. El tutorial muestra una sesión de ejemplo y no debe escribirla en la base; al salir restaura la sesión y la pestaña previas.
- Mantén pesos decimales con coma o punto, edición posterior, reutilización de rutinas y el guardado solo al completar las series. La explicación y el foco de RIR deben señalar el campo real.
- La agenda sigue Calendario → día/hora → rutina → progreso de esa sesión. El progreso de RIR se separa por rutina.
- Para cambios de frontend verifica `node --check public/app.js`, `node --check public/service-worker.js`, `npm run check` y los pasos afectados en una pantalla estrecha. No afirmes haber probado iOS si no lo hiciste.
- Al cambiar recursos offline, revisa la versión de caché del service worker. `app.js` y `styles.css` usan red primero con respaldo offline.
- Un push a `source-migration` activa `.github/workflows/deploy-cloudflare.yml`: prepara D1, aplica migraciones y despliega. Revisa el diff, el estado del workflow y la app publicada. No apliques cambios a datos reales para probar una pantalla.

## Documentación

- `docs/CLAUDE_HANDOFF.md`: decisiones del producto, estado y pruebas pendientes.
- `docs/MIGRATION.md`: vínculo de cuentas y migración desde Sites.
- `docs/SECURITY.md`: controles y riesgos abiertos.
- `docs/SITES_API_CONTRACT.md`: contrato histórico de la demo.
