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

## Comandos

```bash
npm install
npm run db:migrate:local   # D1 local en .wrangler/ (nunca la de producción)
npm run dev                # wrangler dev → http://localhost:8787
npm run check              # node --check src/worker.js (lo único que valida CI)
```

No hay suite de tests. Para probar la API, levanta `npm run dev` y usa `curl` con un cookie jar: registro → `/api/auth/me` → perfil → workouts.

## Reglas técnicas

- Migraciones: nunca edites una migración ya aplicada. Crea un archivo nuevo `migrations/000N_descripcion.sql`; el siguiente número libre es `0004` (no existe `0002` y no hay que reutilizarlo). Las validaciones de `validateProfile` y `validateWorkout` deben coincidir con los `CHECK` del SQL.
- API: el JSON va en camelCase y la base en snake_case; la conversión está en `serialize*`. Toda consulta filtra por `user_id`, y para editar o borrar se usa `WHERE id = ? AND user_id = ?`.
- Idempotencia: `POST /api/workouts` usa `saveToken`, con `UNIQUE(user_id, save_token)`. La transferencia desde Sites usa `sites-transfer-<sourceId>`.
- HTML: todo texto del usuario pasa por `escapeHtml()` antes de entrar en las plantillas de `app.js`.
- Contraseñas: los hashes nuevos son `scrypt-v1$…` (con `node:crypto`). Se siguen verificando los PBKDF2 heredados; no rompas esa compatibilidad.
- Migración Sites: `/api/migrations/sites/prepare` solo acepta el origen de la demo y un JWT ES256 firmado. `/claim` requiere sesión. No cambies `SITES_MIGRATION_PUBLIC_JWK` sin coordinarlo con la demo.
- `wrangler.jsonc`: el `database_id` de marcador se queda así; CI lo reemplaza al desplegar.
- No tocar `recovery/sites-production/`.
- Commits: en inglés con prefijo convencional (`feat:`, `fix:`, `ci:`, `docs:`).

## Pendientes técnicos detectados (2 oct 2026)

- Las cabeceras de seguridad no llegan a los archivos estáticos. Workers Static Assets sirve `public/` antes de ejecutar el Worker, así que `secureAssetResponse()` (CSP, `X-Frame-Options`, etc.) no corre para `/`, `/app.js`, etc. Verificado con `wrangler dev`. `docs/SECURITY.md` dice lo contrario. Arreglo: `"run_worker_first": true` en `assets`, o un archivo `public/_headers`.
- `sessions.expires_at` se guarda en ISO (`…T…Z`) y se compara como texto con `CURRENT_TIMESTAMP` (`YYYY-MM-DD HH:MM:SS`), así que una sesión vale hasta el final de su último día. Lo correcto es usar `sqliteTimestamp()`, como en `site_import_claims`.

## Documentación

- `docs/CLAUDE_HANDOFF.md`: decisiones del producto, estado y pruebas pendientes.
- `docs/MIGRATION.md`: vínculo de cuentas y migración desde Sites.
- `docs/SECURITY.md`: controles y riesgos abiertos.
- `docs/SITES_API_CONTRACT.md`: contrato histórico de la demo.
