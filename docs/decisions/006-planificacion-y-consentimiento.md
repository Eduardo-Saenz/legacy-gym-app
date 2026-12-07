# ADR 006: planificación versionada y consentimiento por relación

Estado: aceptado para la Fase 3A.

## Contexto

El catálogo, las rutinas y sus asignaciones deben permitir trabajar al coach sin alterar lo que recibió un cliente. Una relación activa por sí sola no autoriza el acceso a su historial.

## Decisión

- Cada membresía mantiene su catálogo y plantillas de autoría. Solo el coach titular puede modificarlos. Los ejercicios publicados y no archivados se ofrecen a sus clientes activos en una biblioteca de lectura.
- Publicar una sesión fija su prescripción y un snapshot del contenido necesario de los ejercicios. Un programa publicado referencia versiones concretas de esas sesiones en una secuencia ordenada.
- Una asignación referencia una versión publicada del programa. Cambiar una biblioteca o publicar otra versión no cambia las asignaciones existentes.
- `planning_read` permite al coach actual consultar las asignaciones y revisiones del cliente, incluidas las anteriores. `planning_assign` permite asignar o actualizar y requiere también lectura. Ambos se conceden explícitamente por el titular y se vinculan a la relación actual.
- El cliente conserva las asignaciones y snapshots al terminar la relación. El coach anterior pierde acceso al vínculo con el cliente; conserva sus recursos de autoría. Una asignación de una relación terminada aparece como anterior.
- La revisión observada y bloqueos compartidos con el consentimiento impiden sobrescrituras y escrituras posteriores a una revocación confirmada.

## Consecuencias

La biblioteca de ejercicios no expone fichas ni historial de clientes. Los snapshots pueden sobrevivir a un ejercicio archivado o un cambio de coach. El registro de actividad y la vigencia de rutinas anteriores para iniciar entrenamientos se resolverán en la Fase 3B.
