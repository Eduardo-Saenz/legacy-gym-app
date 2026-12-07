# Fase 3A: planificación de rutinas

## Alcance

El portal del coach ofrece un catálogo propio dentro de cada membresía, plantillas de sesión con borrador y versiones publicadas, programas ordenados de sesiones y asignaciones a clientes activos. El cliente consulta su rutina vigente, sus asignaciones anteriores y una biblioteca de ejercicios publicados por su coach activo.

Cada ejercicio incluye descripción, técnica, material, categoría, métricas compatibles y video opcional de YouTube o Vimeo. El editor permite bloques convencionales o circuitos, reordenar ejercicios y bloques, configurar series, repeticiones o duración, carga y distancia compatibles, instrucciones y descansos. La vista previa distingue tiempo programado y estimación de tres segundos por repetición. Las fechas de un programa son sugerencias; no programan notificaciones.

Un borrador guardado debe contener una sesión válida (objetivo, al menos un bloque y un ejercicio). Las versiones publicadas conservan snapshots del ejercicio; cambiar o archivar el catálogo no cambia la prescripción anterior. Al editar o copiar una sesión se conserva el snapshot de los ejercicios existentes. Volver a seleccionar la misma referencia no refresca ese snapshot. Las plantillas y programas tienen control de versión para rechazar escrituras desactualizadas.

## Consentimiento e historial

El cliente concede por separado `planning_read` (consulta de todas sus asignaciones y revisiones) y `planning_assign` (asignación y actualización). Asignar exige ambos permisos y una relación y membresía vigentes. Invitar o aceptar la invitación no los concede.

La consulta de las asignaciones usa RLS con titularidad o relación actual y consentimiento de lectura. Tras una transferencia, el nuevo coach puede consultar el historial con autorización nueva; el anterior pierde acceso a las asignaciones. La biblioteca del coach anterior deja de estar disponible para el cliente, pero los snapshots asignados permanecen legibles. Las plantillas y los programas de autoría del coach siguen siendo parte de su biblioteca propia; el consentimiento gobierna su vinculación al historial del cliente.

Publicar una nueva versión no cambia ninguna asignación. El coach elige una versión publicada y confirma la entrega. Puede añadir una revisión a la asignación vigente o cerrarla y crear otra. Las revisiones y versiones previas permanecen disponibles para el cliente. Una asignación deja de marcarse vigente cuando termina la relación o la membresía de origen.

Las escrituras usan la identidad del usuario y RPC con permisos explícitos. Las tablas no admiten INSERT, UPDATE ni DELETE directos desde la Data API. La asignación y los cambios de consentimiento toman el mismo bloqueo del cliente; dos asignaciones sobre la misma revisión no pueden sobrescribirse. La autoría se deriva de `auth.uid()`.

## Validación manual con datos ficticios

1. Arranca el entorno del README y aplica las migraciones pendientes con `corepack pnpm exec supabase migration up --local`. No hace falta reiniciar ni borrar la base.
2. En el portal del coach abre **Planificación de rutinas**, entra al catálogo y crea un ejercicio. Selecciona repeticiones o duración y las métricas adicionales necesarias.
3. Crea una plantilla, añade un bloque y un ejercicio, revisa la vista previa y publica una versión.
4. Crea un programa, añade la sesión publicada y publica el programa.
5. Como cliente, concede consulta y asignación de rutinas desde las autorizaciones de su portal.
6. Como coach, abre el cliente y su planificación, selecciona programa y versión y confirma la asignación.
7. Como cliente, abre **Mis rutinas y ejercicios** y despliega las sesiones y sus instrucciones.
8. Publica cambios en la plantilla o el programa: la asignación anterior debe seguir mostrando su versión. Asigna explícitamente la nueva versión para actualizarla.
9. Revoca la consulta como cliente y recarga el coach: no debe mostrar las asignaciones ni permitir actualizarlas. El cliente conserva acceso.

## Comprobaciones y límites

Las comprobaciones son las del README. `db:test` incluye controles pgTAP de RLS/grants y acceso directo con JWT reales de Auth local: aislamiento, autoría, snapshots, conflictos concurrentes, consentimiento, revocación y transferencia. `test:e2e:access` cubre crear, publicar, asignar y consultar desde ambos portales y revocar el acceso.

No se incorpora un contrato HTTP nuevo: la interfaz usa Server Actions y la identidad de sesión. El contrato móvil de planificación se definirá cuando exista ese consumidor. No se añadieron dependencias.

El registro de entrenamientos, su idempotencia y sus correcciones corresponden a la Fase 3B. El [ADR 007](decisions/007-registro-y-correccion-de-entrenamientos.md) exige una asignación vigente para los nuevos inicios de la Fase 3B. Esta fase permite consultarla y no implementa el inicio de entrenamientos. No habilita datos reales ni despliegue de producción.
