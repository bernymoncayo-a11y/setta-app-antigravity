# SETTA

Aplicación de seguimiento, progreso y coaching de entrenamiento de Bernardo Lupera.

La aplicación se publica desde la rama `source-migration` en Cloudflare Workers + D1: https://setta-app.setta-bernymoncayo.workers.dev/. La versión de ChatGPT Sites permanece como demo y respaldo. `source-migration` es la rama predeterminada; `main` solo guarda puntos de control de la migración.

## Estado

- Frontend PWA editable, API, esquema D1, cuentas, perfiles, entrenamientos, calendario, progreso y tutorial: incluidos.
- Transferencia de datos desde Sites: flujo de preparación/reclamación incluido; verificar los datos de cada persona antes de considerar terminada la migración.
- Recuperación de borradores y actualización de recursos instalados: incluidas.

## Desarrollo

```bash
npm install
npm run db:migrate:local
npm run dev
```

`wrangler.jsonc` conserva un ID de marcador. El workflow de GitHub configura la base D1 de producción usando secretos antes del despliegue; para desarrollo local usa una configuración propia. No publiques credenciales ni exportaciones de usuarios.

Consulta [CLAUDE.md](CLAUDE.md) y [docs/CLAUDE_HANDOFF.md](docs/CLAUDE_HANDOFF.md) para continuar en Claude Code, y [docs/MIGRATION.md](docs/MIGRATION.md) para la transferencia de cuentas desde Sites.

## Principios de seguridad

El Worker aplica separación por `user_id`, sesiones `HttpOnly`, hash de contraseña scrypt (con verificación de hashes PBKDF2 heredados), tokens de sesión almacenados como hash, política CSP y guardado idempotente. Consulta [docs/SECURITY.md](docs/SECURITY.md) antes de cambios de autenticación o datos.
