# Seguridad de SETTA

## Controles implementados

- Todas las consultas de perfiles y entrenamientos se filtran por `user_id`.
- Gimnasios: el acceso de dueño y entrenadores a datos de socios pasa por una sola función, `gymAccess()`, que exige que quien llama y cada cuenta afectada sean miembros activos del mismo gimnasio, con un rol permitido. Solo reciben agregados (última sesión, días de la semana, meta y récords); nunca sesiones, series, notas ni molestias, ni el correo. El socio ve qué compartirá antes de unirse y puede salir cuando quiera. `scripts/checks/gym-isolation.mjs` lo comprueba entre dos gimnasios y entre socios.
- Las contraseñas nuevas se derivan con scrypt y salt aleatorio; se verifican también hashes PBKDF2-SHA-256 heredados de 210.000 iteraciones.
- Los tokens de sesión tienen 256 bits aleatorios y se almacenan únicamente como SHA-256.
- La cookie de sesión usa `HttpOnly`, `Secure`, `SameSite=Lax` y caducidad de 30 días. En la base, la caducidad se guarda con `sqliteTimestamp()` y se compara con `datetime()`, de modo que la sesión vence en el instante exacto.
- Los entrenamientos usan `saveToken` por usuario para que un reintento no cree duplicados.
- El esquema valida edad, peso, altura, frecuencia, duración, RIR, repeticiones y pesos.
- Las rutas de edición y eliminación comprueban propiedad antes de cambiar datos.
- El frontend escapa todo texto procedente de usuarios antes de insertarlo en HTML.
- El Worker se ejecuta antes que los archivos estáticos (`assets.run_worker_first`), así que todos se sirven con CSP, `frame-ancestors 'none'`, `nosniff` y permisos de cámara, micrófono y ubicación desactivados. La CSP todavía permite atributos `style` en línea, aunque las plantillas de `app.js` ya no los usan; los bloques `<style>` y los scripts en línea siguen bloqueados.
- El service worker nunca almacena en caché las respuestas de `/api/`.
- Límite de intentos (`RATE_LIMITS` en `src/worker.js`, tabla `rate_limits`, migración 0008): fallos de inicio de sesión por correo (5 en 15 min) y por IP (50 en 15 min), registros por IP (60 por hora) y códigos de invitación que fallan por IP (20 en 15 min) y por cuenta al unirse (10 en 15 min). Pasado el límite la ruta responde 429 con `Retry-After`. La IP es `CF-Connecting-IP`; correo, IP y cuenta se guardan como SHA-256, nunca en claro. Los límites por IP dejan margen porque los socios de un gimnasio suelen compartir su Wi-Fi. `scripts/checks/rate-limit.mjs` lo comprueba.
- Recuperación de contraseña (migración 0009): `POST /api/auth/password/forgot` responde igual haya cuenta o no, y cuenta cada solicitud por correo (3 por hora) y por IP (30 por hora), así que ni la respuesta ni el 429 dicen qué correos están registrados. El enlace lleva un token aleatorio de 256 bits que sirve una vez y 60 minutos; la base guarda solo su SHA-256, un enlace nuevo anula el anterior y el token sale de la barra de direcciones al abrir la app. `POST /api/auth/password/reset` exige 10 caracteres, cierra todas las sesiones de la cuenta, levanta el bloqueo de acceso de ese correo y limita los enlaces inventados (20 fallos por IP en 15 min). `scripts/checks/password-reset.mjs` lo comprueba. Está apagada hasta que el Worker tenga los secretos del correo.

## Trabajo pendiente de seguridad

1. Hecho: límite de intentos en registro e inicio de sesión. Revisar las cifras tras el primer piloto (un alta masiva en el Wi-Fi del gimnasio cuenta como una sola IP).
2. Recuperación de contraseña: hecha en el código, falta activarla. Hace falta un dominio propio verificado en Resend y guardar `RESEND_API_KEY` y `MAIL_FROM` como secretos del Worker; hasta entonces la app no la ofrece. La verificación de correo al registrarse sigue pendiente: sin ella, quien se registra con un correo mal escrito no puede recuperar su cuenta.
3. Revisar el flujo de importación con una copia no productiva de los datos.
4. Hacer una prueba multiusuario: ningún ID de Bernardo debe devolver datos de José Andrés o de su papá.
5. Confirmar que los backups de D1 estén habilitados.
6. Revisar dependencias y ejecutar análisis de seguridad antes de cada despliegue.
7. Añadir Google OAuth únicamente después de validar el acceso por correo.
8. Hecho: límite de intentos en `GET /api/gyms/invite` y `POST /api/gyms/join`. El código de 8 caracteres (unos 10¹² valores) sigue siendo la barrera para unirse sin invitación, ahora con 20 fallos por IP y 10 por cuenta cada 15 minutos; el dueño puede renovarlo.
9. Revisar con un abogado el texto que acepta el socio al unirse a un gimnasio y la política de privacidad (ley de protección de datos de Ecuador).
10. Retirar `'unsafe-inline'` de la CSP en `src/worker.js`: `public/app.js` ya aplica los estilos dinámicos con `setProperty()`, así que solo falta el cambio en el Worker y probarlo en un iPhone.

## Datos sensibles

Las notas de molestias deben ser breves y no contener diagnósticos médicos. SETTA ofrece orientación de entrenamiento y no reemplaza una evaluación profesional.
