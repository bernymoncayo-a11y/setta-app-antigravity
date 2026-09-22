# Migración de SETTA

## Objetivo

Separar SETTA de ChatGPT Sites sin interrumpir la versión actual. Sites permanece como demo y respaldo; la nueva producción utilizará Cloudflare Workers, D1 propio y el repositorio privado `bernymoncayo-a11y/setta-app`.

## Estado del checkpoint

- Repositorio privado creado.
- Frontend de producción recuperado desde el despliegue de Sites.
- Contrato de `/api/workouts` y `/api/training-profile` documentado.
- Esquema D1 independiente creado.
- Worker compatible con los endpoints actuales creado.
- Autenticación inicial por correo y contraseña implementada con PBKDF2 y cookies `HttpOnly`.
- PWA independiente creada con Panel, Entrenar, Progreso, Historial, Perfil y tutorial.
- Borradores de 48 horas y recuperación de versiones instaladas implementados.
- Identidad interna separada del proveedor de acceso mediante `auth_identities`.
- Tabla de enlace preparada para asociar usuarios de Sites con usuarios de producción.

## Lo que no debe hacerse

- No apagar ni modificar el despliegue de Sites durante la migración.
- No migrar entrenamientos sin verificar previamente conteos de sesiones y series por usuario.
- No reutilizar el identificador de ChatGPT como ID primario de producción.
- No desplegar `wrangler.jsonc` hasta reemplazar `database_id` y crear `SESSION_SECRET`.

## Siguientes etapas

1. Crear el proyecto y la base D1 en la cuenta propia de Cloudflare.
2. Recuperar/exportar la fuente editable original cuando Sites vuelva a responder.
3. Integrar esa interfaz sobre la API independiente incluida aquí.
4. Exportar usuarios, perfiles, sesiones y series desde Sites.
5. Ejecutar una importación de prueba y comparar conteos y hashes.
6. Probar instalación PWA en iPhone desde el nuevo dominio.
7. Mantener Sites como ambiente demo para cambios antes de producción.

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
