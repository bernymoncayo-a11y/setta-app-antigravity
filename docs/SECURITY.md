# Seguridad de SETTA

## Controles implementados

- Todas las consultas de perfiles y entrenamientos se filtran por `user_id`.
- Las contraseñas nuevas se derivan con scrypt y salt aleatorio; se verifican también hashes PBKDF2-SHA-256 heredados de 210.000 iteraciones.
- Los tokens de sesión tienen 256 bits aleatorios y se almacenan únicamente como SHA-256.
- La cookie de sesión usa `HttpOnly`, `Secure`, `SameSite=Lax` y caducidad de 30 días.
- Los entrenamientos usan `saveToken` por usuario para que un reintento no cree duplicados.
- El esquema valida edad, peso, altura, frecuencia, duración, RIR, repeticiones y pesos.
- Las rutas de edición y eliminación comprueban propiedad antes de cambiar datos.
- El frontend escapa todo texto procedente de usuarios antes de insertarlo en HTML.
- Los activos se sirven con CSP, `frame-ancestors 'none'`, `nosniff` y permisos de cámara, micrófono y ubicación desactivados.
- El service worker nunca almacena en caché las respuestas de `/api/`.

## Trabajo pendiente de seguridad

1. Añadir límite de intentos para registro e inicio de sesión.
2. Activar verificación de correo y recuperación de contraseña.
3. Revisar el flujo de importación con una copia no productiva de los datos.
4. Hacer una prueba multiusuario: ningún ID de Bernardo debe devolver datos de José Andrés o de su papá.
5. Confirmar que los backups de D1 estén habilitados.
6. Revisar dependencias y ejecutar análisis de seguridad antes de cada despliegue.
7. Añadir Google OAuth únicamente después de validar el acceso por correo.

## Datos sensibles

Las notas de molestias deben ser breves y no contener diagnósticos médicos. SETTA ofrece orientación de entrenamiento y no reemplaza una evaluación profesional.
