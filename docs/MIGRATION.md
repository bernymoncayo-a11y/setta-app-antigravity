# Migración de SETTA

## Objetivo

Separar SETTA de ChatGPT Sites sin interrumpir la demo. Sites permanece como respaldo; la producción ya utiliza Cloudflare Workers, D1 propio y la rama `source-migration` del repositorio privado `bernymoncayo-a11y/setta-app`.

## Estado del checkpoint (1 de octubre de 2026)

- Repositorio privado creado.
- Frontend PWA editable implementado y publicado desde `public/`. La captura de la demo anterior está en `recovery/sites-production/`.
- Contrato de `/api/workouts` y `/api/training-profile` documentado.
- Esquema D1 independiente creado.
- Worker compatible con los endpoints actuales creado.
- Autenticación por correo y contraseña implementada con scrypt para nuevos hashes, compatibilidad con PBKDF2 heredado y cookies `HttpOnly`.
- PWA independiente publicada con Panel, Entrenar, Progreso, Historial, Perfil y tutorial.
- Borradores de 48 horas y recuperación de versiones instaladas implementados.
- Identidad interna separada del proveedor de acceso mediante `auth_identities`.
- Tabla de enlace preparada para asociar usuarios de Sites con usuarios de producción.
- Flujo autenticado para preparar y reclamar una transferencia desde Sites implementado. Los datos de cada usuario deben comprobarse antes de declarar completada su migración.

## Lo que no debe hacerse

- No apagar ni modificar el despliegue de Sites durante la migración.
- No migrar entrenamientos sin verificar previamente conteos de sesiones y series por usuario.
- No reutilizar el identificador de ChatGPT como ID primario de producción.
- No guardar credenciales ni datos de usuarios en Git. El workflow configura D1 con secretos de GitHub en tiempo de despliegue; no ejecutar importaciones sobre producción para probar la interfaz.

## Siguientes etapas

1. Verificar por cuenta la transferencia desde Sites y comparar perfil, sesiones y series.
2. Probar el flujo completo en Safari y en la PWA instalada en iPhone, especialmente tutorial, borrador y caché.
3. Realizar una prueba de separación multiusuario y revisión de seguridad antes de ampliar el acceso.
4. Mantener Sites como demo y respaldo durante la transición.

## Estrategia de identidad

Cada persona recibe un `users.id` estable. Los accesos externos viven en `auth_identities`, por ejemplo:

- `sites_chatgpt`: identidad anterior de la demo.
- `password`: acceso inicial en producción.
- `google`: acceso futuro con Google OAuth.

La tabla `migration_identity_links` vincula el sujeto anterior de Sites con el usuario nuevo sin duplicar entrenamientos.

## Validación antes del corte

Para cada usuario se comparará:

- perfil presente o ausente;
- número total de sesiones;
- número total de series;
- fechas mínima y máxima;
- nombres de ejercicios;
- suma de repeticiones;
- suma y decimales de los pesos;
- estado del tutorial;
- sesiones reutilizadas y datos de recuperación.
