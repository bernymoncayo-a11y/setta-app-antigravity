# Traspaso de SETTA a Claude Code

Actualizado: 6 de octubre de 2026. Este documento resume decisiones y trabajo del proyecto, no exporta conversaciones privadas de ChatGPT.

## Dónde está el proyecto

| Elemento | Ubicación |
| --- | --- |
| Código editable | Repositorio privado `bernymoncayo-a11y/setta-app`, rama `source-migration` |
| Aplicación publicada | `https://setta-app.setta-bernymoncayo.workers.dev/` |
| Demo/respaldo anterior | ChatGPT Sites; copia de activos en `recovery/sites-production/` |
| Despliegue | Push a `source-migration` → GitHub Actions → Cloudflare Workers + D1 |

El checkout local usado en ChatGPT se llama `main`, pero sus últimos cambios se publicaron como commits equivalentes en `source-migration`, que es la rama predeterminada del repositorio. El `main` remoto solo guarda puntos de control (bundles de Git) y no tiene la interfaz reciente. En un clon anterior a ese cambio, `git remote set-head origin --auto` actualiza `origin/HEAD`.

## Objetivo de producto

SETTA es una PWA móvil de registro de entrenamiento y progreso para varias cuentas individuales. Bernardo quiere una experiencia tipo app nativa en iPhone: navegación clara, animaciones suaves, detalles bien alineados, sin zoom involuntario ni pantallas saturadas. La identidad visual es SETTA by VENTOR, con fondo oscuro y acentos naranja/rojo. Las recomendaciones usan los datos y entrenamientos de cada persona, sin cruzar cuentas.

## Flujos implementados

- Cuenta por correo/contraseña, sesión con cookie `HttpOnly` y datos en Cloudflare D1.
- Punto de partida en cuatro bloques: datos físicos; experiencia y familiaridad con RIR; plan y disponibilidad; recuperación y limitaciones. Se puede revisar y editar desde el avatar.
- Panel con racha/frecuencia semanal, control de esfuerzo, SETTA Coach y calendario. El calendario abre un mes y después una agenda por días y horas; una sesión lleva a su progreso.
- Entrenar: sesión nueva o rutina guardada; al repetir, preguntar energía, recuperación y molestias; luego registrar ejercicios uno por uno. Permitir añadir series y ejercicios, pesos con coma o punto, RIR y notas. Mostrar Guardar entrenamiento al completar la sesión. Guardar un borrador recuperable; editar o eliminar una sesión desde el historial.
- Progreso: comparación del RIR por rutina (por ejemplo Chest/Back/Leg Day), sesiones de la rutina y detalle por ejercicio. No mezclar rutinas diferentes al comparar.
- Tutorial de 12 pasos si hay rutinas guardadas (10 si no): Panel, calendario, Coach, Entrenar, reutilización/preparación, registro y RIR, añadir ejercicio, Progreso, Historial, Perfil. Opción Saltar y acceso posterior desde perfil. La escena de muestra nunca se guarda y restaura el borrador previo.

## Última corrección del tutorial

El iPhone mostró el paso «Qué es el RIR» con un resaltado desfasado sobre el encabezado y un avance trabado. Se corrigió en el checkpoint de aplicación `fbbdc1f29b69f644232eba5f511333ec441cd1dc`: pasos de la misma vista actualizan solo la tarjeta, el foco apunta al control preciso, el scroll se posiciona sin esperar una animación de 350 ms, la capa oscura evita un `box-shadow` gigante y se suspenden animaciones de entrada repetidas. El service worker usa red primero para JS/CSS y conserva respaldo offline. Se recorrieron los 12 pasos en navegador de escritorio y se probó la geometría RIR con viewport móvil simulado; no se ha validado físicamente en Safari/PWA de iPhone.

## Rediseño de la interfaz (4 de octubre de 2026)

La app reemplazaba todo su HTML en cada toque, así que la barra inferior y la pantalla completa se volvían a animar con cualquier acción. Ahora `render()` parchea el DOM (`patch()` en `public/app.js`): la barra y la cabecera persisten, el indicador de pestaña se desliza, las vistas entran desde el lado hacia el que se navega y los diálogos son hojas inferiores con animación de entrada y de salida. `public/styles.css` se reescribió sobre tokens de diseño (color, tipografía, espaciado, radios, movimiento) y los glifos Unicode pasaron a iconos SVG. Se quitaron los efectos caros en un teléfono: manchas desenfocadas animadas de fondo, `filter: blur` en las entradas y desenfoque tras los diálogos.

Cambios de comportamiento: «Guardar entrenamiento» aparece en cuanto se completa la última serie, sin esperar a otra acción; eliminar una sesión pide confirmación en una hoja propia en lugar del `confirm()` del navegador; al cambiar de pestaña la vista vuelve arriba; y al cerrar sesión el acceso vuelve a «Entrar».

Los tokens están reflejados en el archivo de Figma «SETTA · Sistema de diseño». Verificado en Chromium con viewport de 390×844 (flujos completos, 12 pasos del tutorial, service worker y modo sin red); falta Safari y la PWA instalada en iPhone.

## Catálogo, métricas y Coach (6 de octubre de 2026)

Bernardo quiere vender SETTA a gimnasios de musculación independientes y tiene dos pilotos posibles en Quito (unos 3.000 y 6.000 usuarios al mes); el plan está en `docs/PRODUCT_ROADMAP.md`. Como primer paso, los ejercicios dejaron de ser solo texto libre: `public/exercises.json` es un catálogo de 106 ejercicios con alias y cada serie guarda `exercise_slug`. Sobre eso, Progreso muestra la fuerza por ejercicio y las series semanales por grupo muscular, guardar avisa de los récords y el Coach propone la carga de hoy con reglas explicables (`coachPlan()`), además de resumir qué atender en la semana (`coachInsights()`). El Coach con un modelo de lenguaje está diseñado y pendiente de una clave de API, un presupuesto y el texto de consentimiento.

Verificado en Edge con viewport de teléfono; falta Safari y la PWA instalada. Las pantallas nuevas están en la página «Pantallas» del archivo de Figma.

## Gimnasios (6 de octubre de 2026)

Punto 2 de la hoja de ruta (fase 1, gimnasio mínimo vendible), en cuatro partes:

- **Gimnasios y roles** (migración 0005): quien crea un gimnasio queda como dueño; los socios se unen con `?gym=CÓDIGO` o el QR de la pestaña Gimnasio, que se dibuja en SVG dentro de `app.js` para no cargar scripts externos con la CSP actual. Antes de unirse, una hoja dice qué verá el gimnasio. El dueño cambia roles, renueva el código y nunca deja el gimnasio sin dueño.
- **Panel** para dueño y entrenadores: socios, quién entrenó, quién cumple su meta semanal, socios en riesgo (10 días o más sin registrar) y récords de la semana, con la lista de personas paginada y filtrable. Todo sale de consultas agregadas del Worker.
- **Rutinas del gimnasio** (migración 0006): el entrenador las arma con el catálogo y las asigna; el socio las ve arriba en Entrenar, pasa por el chequeo de cómo llega y las hace con el editor de siempre. `coachPlan()` respeta series, repeticiones y RIR del entrenador y solo mueve el peso.
- **Marca:** nombre en la cabecera y color en todos los tokens de acento (`brandTokens()`).

Verificado en Chromium sin interfaz a 390×844 con `scripts/checks/gym-isolation.mjs` y `scripts/checks/gym-ui.mjs`, y con 3.000 socios sembrados en la D1 local. Falta Safari, la PWA instalada en iPhone y el logo del gimnasio. En la página «Pantallas» de Figma se añadieron «Unirse al gimnasio», «Panel del gimnasio» y «Rutina asignada» con las variables `SETTA` y los estilos `SETTA/*`; no se pudieron revisar con una captura porque el plan gratuito agotó las llamadas del conector, y faltan el editor de rutinas, la hoja para asignar y la tarjeta de marca.

## Fase 0: descanso, libras y límite de intentos (6 de octubre de 2026)

- **Temporizador de descanso (0.8):** en el editor de ejercicios hay 1:00, 1:30, 2:00 y 3:00. La cuenta atrás flota sobre la barra inferior, se basa en una hora de fin (sobrevive a los renders, al cambio de pestaña y a la app en segundo plano) y cada segundo solo cambia su propio nodo. Al terminar: toast y vibración donde exista (en iPhone no hay). La duración preferida va en `localStorage` por usuario; nada llega al entrenamiento ni a la base, y el tutorial no lo muestra.
- **Libras (0.7, migración 0007):** `training_profiles.weight_unit` ('kg' o 'lb'). La base sigue en kilos; `app.js` convierte al escribir y al mostrar (`fromKg`, `toKg`, `formatWeight`) y redondea para que un peso escrito en libras se lea igual al editar. Cada sesión en curso guarda su unidad (`train.unit`) y se convierte si cambia el perfil. El Coach sube 5 lb desde 45 lb y 2,5 lb por debajo. Falta confirmar con los gimnasios de Quito qué usan.
- **Límite de intentos (parte del 0.5, migración 0008):** ver `docs/SECURITY.md`. La recuperación de contraseña no está: espera a que Bernardo elija proveedor de correo y guarde la clave como secreto de Cloudflare.

Verificado en Chromium sin interfaz a 390×844 con `scripts/checks/rest-timer.mjs`, `units.mjs` y `rate-limit.mjs`, además de las comprobaciones anteriores. Falta Safari y la PWA instalada en iPhone (sobre todo el temporizador con la pantalla bloqueada).

## Recuperación de contraseña (6 de octubre de 2026)

En «Entrar» aparece «¿Olvidaste tu contraseña?». La persona escribe su correo, recibe un enlace de un solo uso que caduca en 60 minutos y, al abrirlo, elige la contraseña nueva; al guardarla entra y se cierran sus otras sesiones. La respuesta es la misma haya cuenta o no. Detalle y límites en `docs/SECURITY.md`.

El correo sale por Resend (plan gratuito: 3.000 correos al mes, 100 al día) porque funciona con el plan gratuito de Workers y sin tocar `wrangler.jsonc`; Cloudflare Email Service sigue en beta y exige el plan de pago. Cambiar de proveedor es reescribir `sendMail()`.

**Está apagada en producción.** Sin los secretos `RESEND_API_KEY` y `MAIL_FROM` el Worker responde `passwordRecovery: false` y la app no muestra el enlace. Para activarla, Bernardo necesita: un dominio propio, verificarlo en Resend (registros DNS), crear una clave de API allí y guardar los dos valores como secretos del Worker en el panel de Cloudflare. Con secretos, el siguiente despliegue no los borra.

Verificado en Chromium sin interfaz a 390×844 con `scripts/checks/password-reset.mjs`, contra un servidor local que hace de proveedor de correo. No se ha enviado ningún correo real ni se ha probado en Safari o en la PWA instalada. En iPhone el enlace del correo se abre en Safari, no en la PWA: la contraseña se cambia allí y después se entra en la app instalada con la nueva. Las pantallas no están en Figma (conector sin llamadas este mes).

## Decisiones y pendientes

- La versión de Sites permanece como demo/respaldo. Hay código para preparar y reclamar una transferencia vinculada a la cuenta autenticada, pero verifica por usuario qué perfiles, sesiones y series llegaron antes de declarar la migración completa. Evita duplicados y compara conteos. No vuelques datos personales en el repositorio.
- Las solicitudes anteriores incluyeron 1RM y comparaciones por ejercicio, separación por grupo muscular, clasificación correcta de ejercicios como elevaciones laterales, racha basada en frecuencia semanal y recomendaciones según molestias. Verifica en código y producto qué partes están implementadas antes de prometerlas.
- La prueba de mayor valor ahora es recorrer el tutorial y el perfil en un iPhone instalado como PWA: avanzar y retroceder rápidamente, ver el control que explica cada tarjeta, probar pantallas cortas y largas, y confirmar que la sesión en curso no cambia al salir.
- Revisar accesibilidad, rendimiento y seguridad multiusuario antes de nuevos cambios de producción. `docs/SECURITY.md` recoge controles y trabajos pendientes.

## Desarrollo y despliegue

```bash
npm install
npm run check
node --check public/app.js
node --check public/service-worker.js
```

`wrangler.jsonc` contiene un `database_id` de marcador. El workflow de despliegue ejecuta `scripts/configure-cloudflare.mjs` con secretos de GitHub antes de migraciones y deploy; no guardes el ID ni secretos de producción en los documentos de traspaso. Para desarrollo local configura una D1 local siguiendo el README y revisa las migraciones antes de ejecutarlas. La app publicada usa un Worker, no Cloudflare Pages.

Si Bernardo quiere pasar también el texto completo de este chat a Claude, debe exportarlo desde ChatGPT y compartir solo las conversaciones pertinentes en privado. El ZIP de la cuenta puede contener otros chats y datos sensibles; no lo subas al repositorio. Claude Code no adquiere automáticamente el historial, los archivos de Library, las sesiones de conectores ni los secretos de este entorno.
