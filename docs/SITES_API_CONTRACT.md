# Contrato recuperado de Sites

Este documento se obtuvo de la versión desplegada de SETTA el 21 de septiembre de 2026. Sirve para mantener compatibilidad mientras se recupera la fuente editable original.

## Perfil

### `GET /api/training-profile`

Respuesta:

```json
{ "profile": null }
```

o un perfil con `age`, `weightKg`, `heightCm`, `hasTrainedBefore`, `trainingMonths`, `rirFamiliarity`, `primaryGoal`, `daysPerWeek`, `sessionMinutes`, `equipment`, `sleepHours`, `hasLimitations`, `limitationsNote` y `navigationTutorialCompletedAt`.

### `PUT /api/training-profile`

Guarda el perfil completo. La interfaz convierte `trainingYears` a `trainingMonths` antes de enviarlo.

### `PATCH /api/training-profile`

```json
{ "action": "complete_navigation_tutorial" }
```

## Entrenamientos

### `GET /api/workouts`

Devuelve `{ "workouts": [] }`. Cada sesión contiene `id`, nombre, fecha, duración, notas, datos de recuperación y una lista de series.

### `POST /api/workouts`

```json
{
  "saveToken": "idempotency-token",
  "name": "Chest Day",
  "workoutDate": "2026-09-21",
  "durationMinutes": 60,
  "notes": "",
  "readiness": {
    "energyLevel": 4,
    "recoveryLevel": 4,
    "issueType": "none",
    "issueArea": "",
    "issueNote": ""
  },
  "sets": [
    {
      "exercise": "Press banca",
      "muscleGroup": "Pecho",
      "weight": 72.5,
      "reps": 8,
      "rir": 2
    }
  ]
}
```

`saveToken` debe ser idempotente: repetir el guardado no crea otra sesión.

### `PUT /api/workouts`

Recibe el mismo cuerpo y `ids`, una lista de IDs originales. Reemplaza la sesión sin duplicarla y consolida registros antiguos divididos.

### `DELETE /api/workouts?id=123`

Elimina únicamente una sesión perteneciente al usuario autenticado.

## Comportamiento preservado

- Pesos decimales y RIR decimal.
- Edición de sesiones.
- Rutinas reutilizables derivadas del historial.
- Recuperación previa: energía, recuperación y molestias.
- Racha por días distintos entrenados dentro de la semana.
- Tutorial por usuario.
- Verificación posterior al guardado y protección contra duplicados.

