# SETTA: contexto para Claude Code

Lee `docs/CLAUDE_HANDOFF.md` antes de cambiar flujos de producto, datos o despliegue. Este archivo y el código son el traspaso del trabajo hecho en ChatGPT; el historial de la conversación no se importa automáticamente.

## Fuente de verdad

- Repositorio privado: `bernymoncayo-a11y/setta-app`.
- Rama de producción, de desarrollo y predeterminada del repositorio: `source-migration`. `main` solo guarda puntos de control de la migración (bundles de Git), no comparte historial con `source-migration` y no debe usarse como base ni fusionarse. Confirma la rama antes de editar o publicar.
- Producción: `https://setta-app.setta-bernymoncayo.workers.dev/`.
- `public/app.js`: interfaz y estado en JavaScript sin framework; `public/styles.css`: diseño móvil/PWA; `public/service-worker.js`: caché; `src/worker.js`: API de Cloudflare; `migrations/`: esquema D1.
- `recovery/sites-production/` conserva una captura de la demo anterior. La demo en ChatGPT Sites debe seguir disponible como respaldo.

## Cómo trabajar

- Habla con Bernardo en español, de forma directa. Prioriza una interfaz fluida en iPhone, con foco y contenido visibles en cada paso.
- Mantén la estructura visual y el flujo con Figma: toda pantalla o componente nuevo usa los tokens y estilos del sistema de diseño, y se añade o actualiza en la página «Pantallas» del archivo de Figma en el mismo trabajo.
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
npm run dev                # wrangler dev → http://localhost:8787, con el correo apuntando a un servidor local de pruebas
npm run check              # node --check src/worker.js (lo único que valida CI)
npm run db:seed:local      # carga el año simulado de SETTA (scripts/seed-demo.mjs) en la D1 local
```

No hay tests unitarios. Con `npm run dev` levantado, `scripts/checks/` tiene comprobaciones de extremo a extremo contra la D1 local, en un navegador sin interfaz (Edge, Chrome o Chromium; `SETTA_BROWSER` indica la ruta si no lo encuentra):

```bash
node scripts/checks/catalog.mjs          # catálogo sin alias duplicados (no necesita servidor)
node scripts/checks/catalog-ui.mjs       # sugerencias, última vez, Coach y métricas
node scripts/checks/tutorial.mjs         # los 12 pasos del tutorial
node scripts/checks/motion.mjs           # qué se anima en cada interacción
node scripts/checks/service-worker.mjs   # caché, modo sin red y CSP
node scripts/checks/session-expiry.mjs   # caducidad de sesiones
node scripts/checks/gym-isolation.mjs    # aislamiento entre gimnasios y entre socios (solo API)
node scripts/checks/gym-ui.mjs           # unirse, panel, roles, rutinas asignadas y marca
node scripts/checks/rest-timer.mjs       # temporizador de descanso
node scripts/checks/units.mjs            # kilos y libras
node scripts/checks/rate-limit.mjs       # límite de intentos (solo API)
node scripts/checks/password-reset.mjs   # recuperación de contraseña: API, correo y pantallas
node scripts/checks/finance.mjs          # finanzas del dueño: pagos, CSV, costos, scorecard y churn (solo API)
node scripts/checks/history-pages.mjs    # historial en páginas: cursor, aislamiento, récords y app
node scripts/checks/admin.mjs            # administración de SETTA: acceso, contratos, cobros, costos y scorecard (solo API)
node scripts/checks/coach.mjs            # Coach con IA: petición a la API (simulada en :8790), contexto, tope diario y hoja del chat
```

Crean cuentas `local-…@example.test` en la D1 local, nunca en producción. `SETTA_SCREENSHOTS=<carpeta>` hace que `gym-ui.mjs` y `password-reset.mjs` guarden una captura de cada pantalla. `password-reset.mjs` levanta en el puerto 8789 un servidor que hace de proveedor de correo y lee el enlace del propio correo. Al añadir un flujo, añade o amplía su comprobación. Para probar la API a mano, usa `curl` con un cookie jar: registro → `/api/auth/me` → perfil → workouts.

## Reglas técnicas

- Migraciones: nunca edites una migración ya aplicada. Crea un archivo nuevo `migrations/000N_descripcion.sql`; el siguiente número libre es `0015` (no existe `0002` y no hay que reutilizarlo). Las validaciones de `validateProfile` y `validateWorkout` deben coincidir con los `CHECK` del SQL.
- API: el JSON va en camelCase y la base en snake_case; la conversión está en `serialize*`. Toda consulta filtra por `user_id`, y para editar o borrar se usa `WHERE id = ? AND user_id = ?`.
- Gimnasios: la única excepción a filtrar por `user_id`. Toda ruta que lee datos de otra cuenta pasa antes por `gymAccess()` en `src/worker.js`: quien llama debe ser miembro activo del gimnasio con un rol permitido, y cada cuenta afectada, miembro activo del mismo gimnasio. Lo de un gimnasio se edita con `WHERE id = ? AND gym_id = ?`. El dueño y los entrenadores solo reciben agregados (última sesión, días de la semana, meta, récords), nunca sesiones, series, notas ni molestias; un socio nunca ve a otro socio. `RISK_DAYS` está en `src/worker.js` y en `public/app.js` y deben coincidir. Si añades una ruta de gimnasio, amplía `scripts/checks/gym-isolation.mjs`.
- Historial: `GET /api/workouts` pagina (60 por página, máximo 100; `before` es el cursor `YYYY-MM-DD_<id>`). Nunca armes un `IN (?, ?, …)` con una lista que pueda pasar de 100 elementos: D1 rechaza más de 100 parámetros por consulta; usa una subconsulta. La app solo tiene cargado lo reciente, así que un récord se compara también contra `state.olderBests` (`bestBefore()`), no solo contra `state.workouts`.
- Idempotencia: `POST /api/workouts` usa `saveToken`, con `UNIQUE(user_id, save_token)`. La transferencia desde Sites usa `sites-transfer-<sourceId>`.
- Ejercicios: el catálogo es `public/exercises.json` (nombre, grupo muscular, equipamiento y alias); añadir un ejercicio o un alias es un cambio de código, sin migración. Cada serie guarda `exercise_slug`; un nombre que el catálogo no conoce sigue funcionando como texto libre. `exerciseKey()` está duplicada en `src/worker.js` y `public/app.js` y las dos copias deben ser idénticas.
- Coach: las reglas de progresión están en `coachPlan()` y los avisos semanales en `coachInsights()`, ambos en `public/app.js`. Cualquier cambio debe poder explicarse al socio en una frase. Con una rutina del entrenador, `coachPlan()` recibe su objetivo (series, repeticiones y RIR) y solo mueve el peso.
- HTML: todo texto del usuario pasa por `escapeHtml()` antes de entrar en las plantillas de `app.js`.
- Render: `render()` genera HTML y `patch()` actualiza el DOM que ya existe; no reemplaces `app.innerHTML`, porque reinicia animaciones, foco y scroll. `data-key` da identidad a un nodo (si la clave cambia se recrea y repite su animación de entrada), `data-style` aplica estilos dinámicos con `setProperty()` (las plantillas no llevan atributos `style`) y `data-exit` anima la salida. Los eventos se delegan una sola vez en `installEvents()`.
- Diseño: colores, tipografía, espaciado, radios y movimiento salen de los tokens de `:root` en `styles.css`, reflejados como variables en el archivo de Figma «SETTA · Sistema de diseño». Texto de interfaz de 11 px como mínimo, iconos con `icon()` y animaciones de entrada solo con `transform` y `opacity`.
- Marca del gimnasio: `brandTokens()` en `app.js` deriva toda la familia de acento del color del gimnasio y la pone en `<html>`. Los tintes de acento se escriben `rgba(var(--accent-rgb), …)` (o `--accent-mid-rgb`, `--accent-strong-rgb`, `--accent-deep-rgb`), nunca con el naranja en literal, para que sigan a la marca.
- Contraseñas: los hashes nuevos son `scrypt-v1$…` (con `node:crypto`). Se siguen verificando los PBKDF2 heredados; no rompas esa compatibilidad.
- Migración Sites: `/api/migrations/sites/prepare` solo acepta el origen de la demo y un JWT ES256 firmado. `/claim` requiere sesión. No cambies `SITES_MIGRATION_PUBLIC_JWK` sin coordinarlo con la demo.
- `wrangler.jsonc`: el `database_id` de marcador se queda así; CI lo reemplaza al desplegar. No le pongas comentarios: `scripts/configure-cloudflare.mjs` lo lee con `JSON.parse`.
- Cabeceras: `assets.run_worker_first` hace que el Worker atienda también los archivos estáticos, y `secureAssetResponse()` les pone la CSP y el resto de cabeceras. Compruébalo con `curl -I` sobre `/` y `/app.js` en `wrangler dev`.
- Pesos: la base guarda kilos. Con `weight_unit = 'lb'` en el perfil, `app.js` convierte al escribir y al mostrar (`fromKg`, `toKg`, `formatWeight`); cada sesión en curso lleva su unidad en `train.unit`. `coachPlan()` recibe kilos y devuelve la unidad pedida.
- Límite de intentos: `RATE_LIMITS` en `src/worker.js` (tabla `rate_limits`). Una ruta nueva que valide un secreto o un código usa `rateSubjects()`, `rateLimited()` y `countAttempt()`, y se amplía `scripts/checks/rate-limit.mjs`. La tabla nombra sus reglas en un `CHECK`, así que una regla nueva pide una migración que la reconstruya (como la `0009`).
- Correo y recuperación de contraseña: el correo sale por la API de Resend con dos secretos del Worker, `RESEND_API_KEY` y `MAIL_FROM` (`sendMail()` en `src/worker.js`). Sin ellos `/api/auth/me` responde `passwordRecovery: false` y la app no muestra «¿Olvidaste tu contraseña?». `MAIL_API_URL` solo existe para que `npm run dev` apunte a un servidor de pruebas; no se define en producción. El enlace lleva un token de un solo uso y 60 minutos, del que la base guarda el SHA-256 (`password_resets`); cambiar la contraseña cierra todas las sesiones. Nunca registres el token ni el enlace en los logs.
- Finanzas del gimnasio: solo el dueño (`gymAccess` con `roles: ["owner"]`) lee o escribe `gym_payments` y `gym_expenses` (migración `0010`). `gymFinance()` en `src/worker.js` arma el Balanced Scorecard y el churn con lo que la app registra: pagos que carga el dueño, sesiones, altas y rutinas asignadas. No hay estimaciones: un indicador sin datos llega como `null` y la pantalla dice qué registrar. Las metas son fijas y viven en `FINANCE_TARGETS`, cada una con su `basis` (de dónde sale), que la pantalla muestra. El churn del mes es la parte de los socios que entrenaron el mes anterior y no volvieron a entrenar; solo cuentan sesiones mientras eran socios. Si cambias un indicador o una meta, amplía `scripts/checks/finance.mjs`.
- Administración de SETTA: es el negocio de SETTA (vender la plataforma a gimnasios), no el de un gimnasio. Entra quien tenga su correo en el secreto `SETTA_ADMIN_EMAILS` del Worker (separados por comas; `npm run dev` usa `local-admin-setta@example.test`); `/api/auth/me` lo devuelve como `isAdmin` y la app le muestra solo las pestañas `admin-*` (Resumen, Proyección, Gimnasios, Cobros, Costos), sin entrenamiento ni perfil. Las rutas son `/api/admin/*` (`handleAdmin()` en `src/worker.js`) y las tablas `setta_contracts`, `setta_charges`, `setta_costs` y `setta_market` (migraciones `0011`, `0012`, que separa la categoría `ventas` para el CAC, y `0013`, el tamaño del mercado de Bass). El precio aprobado vive en `SETTA_TIERS`: licencia única de US$ 800, 1.150 o 1.500 según los usuarios declarados (hasta 6.000, hasta 9.000, más) y un fee mensual fijo de US$ 300 (`SETTA_FEE`). Las metas del scorecard de SETTA están en `SETTA_TARGETS` con su `basis`. De un gimnasio, la administración solo recibe cifras (socios, activos, hábito, activación) y el nombre del dueño; nunca socios, sesiones ni molestias. Si cambias una ruta o un indicador, amplía `scripts/checks/admin.mjs`.
- Proyección de SETTA: `GET /api/admin/forecast` (`adminForecast()`) usa el modelo de difusión de Bass: gimnasios nuevos del mes = (p + q·N/m)·(m − N), con N = gimnasios que alguna vez empezaron a pagar. Los datos aún no fijan m, así que cada escenario (conservador, base, optimista) toma m de `setta_market` (`PUT /api/admin/market`, editable en la pestaña; en el año 1: pilotos, demos y contactados) y `bassFit()` ajusta p (0,0005–0,05) y q (0–0,99) por mínimos cuadrados. El MRR proyectado = pagando × (1 − churn) + nuevos, por el fee promedio; las ventas suman la licencia promedio de cada nuevo. La tendencia lineal, Holt amortiguado y el embudo comercial quedan como `comparison`. Todo debe dar lo mismo que las hojas Bass y Forecast del Excel (`analisis_y_excel.py`): si cambias uno, cambia el otro. La meta de ventas es `SALES_GOAL` (+30 % sobre lo facturado en los últimos 12 meses). La prueba hacia atrás corta 3 meses antes del último mes completo y mide el MAPE. Los pilotos de un mes se cuentan al cierre (`pilotAtEnd()`); el uso de los gimnasios en piloto sigue con `pilotIn()`.
- Asistente de decisiones del scorecard: `decisionAnswer()` en `public/app.js`, gratis y solo con las cifras del scorecard (bajo meta, mapa estratégico, caja y concentración). Prioriza el impulsor bajo meta cuyo objetivo impulsado también está bajo meta y recomienda la `decision` de cada indicador.
- Gráficos: solo líneas, con `lineChart()` y `sparkline()` de `public/app.js`; no hay barras. Los colores son los tokens `--chart-*` de `styles.css` y se usan por clase: `s-real` lo que pasó, `s-1`/`s-2`/`s-3` los escenarios de Bass (base, conservador, optimista) u otras medidas, `s-ref` costos y `s-goal` metas, punteadas. Como mucho tres colores por gráfico: esos tres pasan la prueba de daltonismo entre sí sobre la superficie oscura.
- Copia `setta-app-antigravity`: despliega como Worker `setta-antigravity` con su propia D1 `setta-antigravity` en la misma cuenta de Cloudflare; nunca le pongas los nombres de producción. El workflow copia a secretos del Worker `ANTHROPIC_API_KEY` y `SETTA_ADMIN_EMAILS` desde los secretos de Actions y, si la base no tiene contratos, carga el año simulado de `scripts/seed-demo.mjs` (14 gimnasios, al menos uno nuevo pagando cada mes, 11 pagando al cierre; cuentas `@demo.setta.test` sin contraseña).
- Coach con IA: `POST /api/coach/chat` (`coachChat()` en `src/worker.js`) con el SDK oficial `@anthropic-ai/sdk`, modelo `COACH_MODEL` (`claude-opus-5-5`), effort `low` y `fallbacks: "default"`. El sistema fijo va en caché y aparte el perfil y las últimas 8 sesiones del propio socio; nunca datos de otra cuenta. La app guarda la conversación solo en memoria y pide consentimiento antes del primer envío; la base solo cuenta mensajes y tokens por día (`coach_usage`, migración `0014`, tope `COACH_DAILY_MESSAGES`). Sin `ANTHROPIC_API_KEY` el Coach no se apaga: `/api/auth/me` responde `coachMode: "rules"` y `coachRules()` contesta gratis con los datos del socio (`coachData()`): pesos por RIR, próxima sesión, estancamiento por bloques de 3 sesiones, técnica (`COACH_TECHNIQUE`), calentamiento, descanso, constancia y molestias; nada sale de la app y la hoja lo rotula «con tus datos», no IA. `ANTHROPIC_BASE_URL` solo existe en `npm run dev` para apuntar al simulador de `coach.mjs`.
- Scorecard de SETTA (Kaplan y Norton, desde el dueño de SETTA, no de un gimnasio): `SETTA_STRATEGY` es la estrategia en una frase y `SETTA_OBJECTIVES` el mapa estratégico (F1; C1, C2; P1–P3; A1, A2, cada uno con los objetivos que impulsa). Cada indicador de `SETTA_TARGETS` mide un objetivo, es de `Resultado` o `Impulsor` y lleva `target`, `basis` y `decision` (la iniciativa si queda bajo meta). Financiera: ingresos de 12 meses (`settaYear()`, meta = costos × 1,25), crecimiento del MRR y margen bruto. Cliente: gimnasios nuevos pagando en el trimestre, cuota del mercado objetivo (`setta_market` base) y NRR a 6 meses. Procesos: conversión de pilotos, CAC payback y gimnasios sanos (`settaGymHealth()`). Aprendizaje: hábito, uso del Coach con IA (`settaCoachUse()`) y costo de servir por gimnasio. El churn de gimnasios no es un indicador del scorecard: entra solo en la proyección. La pestaña Proyección se lee sin saber de modelos: arriba el plan del embudo en gimnasios enteros (los esperados se cuentan en el mes en que su total llega al siguiente entero), con tres caminos (lento, igual, rápido), dos gráficas (gimnasios y dinero), la tabla mes a mes (entran, se van, pagan, vendido, queda) y la meta; Bass, la prueba hacia atrás y la comparación quedan detrás de «Ver el detalle técnico». Bass se grafica acumulado. El embudo mide el retraso piloto → pago (1 a 3 meses) en los datos. Antes mostraba primero el modelo de menor MAPE en la prueba hacia atrás (`bestModel`), con tres escenarios del embudo (`funnelScenarios`: trimestre de pilotos más lento, ritmo de 6 meses y más rápido; churn observado ×2, ×1 y ×½) en una gráfica de MRR y otra de gimnasios con y sin churn, y Bass como techo de mercado.
- Fechas: lo que se compara con `CURRENT_TIMESTAMP` se guarda con `sqliteTimestamp()`, no con `toISOString()`.
- No tocar `recovery/sites-production/`.
- Commits: en inglés con prefijo convencional (`feat:`, `fix:`, `ci:`, `docs:`).

## Pendientes técnicos

- La vista Finanzas del dueño (scorecard, churn, pagos y costos), la administración de SETTA, el chat del Coach con IA y el token `--color-success` no están en Figma; súmalos a «Pantallas» y «Fundamentos» cuando el conector tenga llamadas.
- La CSP todavía permite atributos `style` en línea (`style-src-attr 'unsafe-inline'`), aunque las plantillas de `public/app.js` ya no los usan desde el rediseño del 4 oct 2026. Falta retirar `'unsafe-inline'` en `secureAssetResponse()` y comprobarlo en un iPhone.
- El rediseño (motor de render, hojas inferiores, tokens) se verificó en Chromium con viewport de teléfono, no en Safari ni en la PWA instalada.
- La recuperación de contraseña está en el código pero apagada en producción hasta que existan los secretos `RESEND_API_KEY` y `MAIL_FROM`, lo que exige un dominio propio verificado en Resend. Nunca se ha enviado un correo real: solo se probó contra el servidor de pruebas local.
- Las pantallas de acceso («Entrar», «Recupera tu acceso» y «Elige tu contraseña nueva») no están en la página «Pantallas» de Figma: el conector agotó las llamadas del mes (6 con asiento de visualización en el plan Starter, y `use_figma` cuenta).

## Documentación

- `docs/CLAUDE_HANDOFF.md`: decisiones del producto, estado y pruebas pendientes.
- `docs/MIGRATION.md`: vínculo de cuentas y migración desde Sites.
- `docs/SECURITY.md`: controles y riesgos abiertos.
- `docs/SITES_API_CONTRACT.md`: contrato histórico de la demo.
- `docs/PRODUCT_ROADMAP.md`: análisis de competidores, propuesta para vender SETTA a gimnasios independientes y hoja de ruta por fases. Es un documento vivo: actualízalo al investigar una app o al empezar o terminar un punto de la hoja de ruta.
- Figma «SETTA · Sistema de diseño» (`https://www.figma.com/design/X1wr5oQxnUZGDofmsQi5OF`): colección de variables `SETTA` y estilos de texto `SETTA/*` que reflejan los tokens de `styles.css`; cada variable lleva su nombre CSS. La página «Fundamentos» muestra los tokens y «Pantallas» las pantallas de la app (Progreso, Registro de ejercicio, Unirse al gimnasio, Panel del gimnasio y Rutina asignada). Los estilos usan Inter porque SF Pro no está disponible al escribir desde el conector. Si cambias un token en el código, cámbialo también allí.
