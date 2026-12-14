# Fase 3B: registro de entrenamientos

## Flujo disponible

El cliente abre **Mis entrenamientos** desde su portal o **Registrar o retomar un entrenamiento** desde sus rutinas. Elige una sesión de la asignación vigente y registra lo realizado por serie: repeticiones o segundos, carga en kg y distancia en metros cuando el ejercicio admite esas métricas.

Los campos realizados comienzan vacíos: la prescripción se muestra aparte y no se registra automáticamente como actividad cumplida. El número inicial de series refleja las series o rondas prescritas. Puede añadir o quitar series y marcar explícitamente un ejercicio como omitido. El avance admite datos incompletos; finalizar exige la métrica principal de cada serie o la omisión del ejercicio. Hay un máximo de 60 series realizadas por ejercicio, notas de hasta 2000 caracteres y límites de métricas iguales a los del editor de planificación.

**Guardar avance** persiste lo realizado para retomarlo desde otro acceso. No hay guardado automático ni funcionamiento sin conexión. Al finalizar, el registro original queda preservado. Las correcciones requieren un motivo de hasta 300 caracteres y añaden una revisión con actor y fecha. La pantalla muestra el resultado vigente, el original y las correcciones. La prescripción permanece inmutable.

## Vigencia, reintentos y concurrencia

- Solo puede iniciarse un entrenamiento desde la última revisión de una asignación vigente y su relación y membresía activas. Las asignaciones sustituidas o de relaciones terminadas no permiten iniciar sesiones nuevas.
- Cada inicio recibe un UUID de solicitud. Repetirlo devuelve el mismo entrenamiento, incluso después de finalizar. Reutilizarlo con otro actor o contenido devuelve conflicto.
- Solo hay un entrenamiento en curso por cliente. Dos inicios de la misma sesión vigente retoman ese entrenamiento y conservan ambas claves de solicitud. Para iniciar otra sesión primero debe finalizarse la anterior.
- Guardar, finalizar y corregir requieren la revisión observada. Una escritura concurrente pierde con conflicto y exige recargar; nunca sobrescribe silenciosamente la otra.
- Un entrenamiento ya iniciado puede retomarse y finalizarse por su titular después de cambiar la rutina o terminar la relación. El historial y sus snapshots siguen siendo suyos. El nuevo coach necesita consentimiento propio para consultar o actuar sobre ese historial.

## Permisos

| Operación del coach | Requisitos adicionales a relación y membresía activas |
| --- | --- |
| Consultar entrenamientos y revisiones | `workout_read` |
| Iniciar una sesión de la rutina vigente | `workout_read`, `workout_write` y `planning_read` |
| Guardar avance o finalizar una sesión existente | `workout_read` y `workout_write` |
| Corregir un entrenamiento finalizado | `workout_read` y `workout_correct` |

El titular opera únicamente sobre sus propios entrenamientos. El permiso de corrección es independiente del de registro y de la autoría. Invitar o asignar una rutina no concede permisos de entrenamiento.

Las tablas `gym_api.workout_sessions` y `gym_api.workout_revisions` tienen RLS y solo admiten lectura directa desde la Data API. Las mutaciones se realizan mediante `start_workout`, `save_workout_progress` y `correct_workout`, con la identidad del usuario. El servidor deriva la autoría y copia la prescripción desde versiones persistidas. Los documentos realizados solo admiten notas, índices de ejercicio, omisión y valores por serie; rechazan campos extra, ejercicios ajenos y métricas incompatibles. El registro de reintentos y sus actores están en `gym_private.workout_start_requests`, sin acceso ordinario.

Todas las escrituras y cambios de consentimiento comparten el bloqueo del cliente. El inicio mantiene bloqueadas la asignación, relación y membresía hasta confirmar. Una revocación confirmada impide accesos posteriores con JWT anteriores.

No se añaden dependencias ni endpoints HTTP propios. Los formularios usan Server Actions y DTO explícitos del módulo `workouts`; las RPC quedan cubiertas por pruebas de Data API. El contrato HTTP para otro consumidor se definirá cuando exista.

## Prueba manual con cuentas ficticias

1. Usa una rutina asignada vigente de la Fase 3A y abre **Mis entrenamientos** como cliente.
2. Inicia una sesión, completa algunas series, guarda el avance y vuelve al listado. Abre **Retomar** y comprueba los valores.
3. Completa las series restantes o marca el ejercicio como omitido. Finaliza y revisa la prescripción y lo realizado.
4. Añade una corrección con motivo. Despliega **Registro original** y verifica que conserva los valores anteriores.
5. Concede al coach consulta, registro y corrección de entrenamientos. Abre **Entrenamientos del cliente** como coach y registra otra sesión.
6. Revoca la consulta como cliente y recarga el coach. Debe perder el acceso al historial y a las mutaciones. El cliente conserva sus registros.
7. Desde dos pestañas edita el mismo avance o corrección. Tras guardar una, la otra debe mostrar conflicto al guardar.

## Validación

Las comprobaciones del README incluyen pruebas unitarias de validación, pgTAP de grants y RLS, acceso directo con JWT reales de Auth local y el recorrido de navegador. Se cubren idempotencia concurrente, claves alternativas después de finalizar, campos manipulados, métricas incompatibles, permisos separados, revocación, transferencia, finalización, snapshots y correcciones concurrentes.

Los dashboards de progreso, los recordatorios, la captura sin rutina y el piloto con datos reales siguen fuera de esta fase.
