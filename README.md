# SETTA

Aplicación de seguimiento, progreso y coaching de entrenamiento de Bernardo Lupera.

Este repositorio es la base de la migración desde ChatGPT Sites hacia una producción independiente en Cloudflare Workers + D1. La versión de Sites permanece activa como demo y respaldo.

## Estado

- Snapshot verificable del frontend desplegado: incluido.
- API independiente compatible: incluida.
- Esquema D1: incluido.
- Autenticación inicial: incluida.
- Frontend PWA independiente y editable: incluido.
- Recuperación segura de borradores y actualizaciones instaladas: incluida.
- Exportación de datos desde Sites: pendiente del restablecimiento del conector.
- Fuente editable completa del frontend: pendiente de recuperar desde Sites.

## Desarrollo

```bash
npm install
npm run db:migrate:local
npm run dev
```

Antes de desplegar, crea una base D1 propia y reemplaza `database_id` en `wrangler.jsonc`.

Consulta [docs/MIGRATION.md](docs/MIGRATION.md) para el plan completo.

## Principios de seguridad

El Worker aplica separación por `user_id`, sesiones `HttpOnly`, hash de contraseña PBKDF2, tokens de sesión almacenados como hash, política CSP y guardado idempotente. Consulta [docs/SECURITY.md](docs/SECURITY.md) antes del primer despliegue público.
