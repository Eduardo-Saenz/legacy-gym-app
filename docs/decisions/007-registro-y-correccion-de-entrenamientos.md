# ADR 007: registro y corrección de entrenamientos

Estado: aceptado para la Fase 3B.

## Contexto

El entrenamiento debe distinguir lo prescrito de lo realizado, resistir reintentos y conservar el historial bajo titularidad del cliente. La Fase 3A dejó pendientes la edición y el uso de rutinas de relaciones anteriores.

## Decisión

- Iniciar exige la última revisión de una asignación vigente. Una rutina de una relación terminada solo permite consultar su historial; no iniciar entrenamientos nuevos. Se permite terminar un entrenamiento ya iniciado.
- La sesión conserva referencias a la asignación y su revisión, la versión de sesión y un snapshot de la prescripción. Los valores realizados comienzan vacíos y se guardan por ejercicio y serie.
- Un UUID de solicitud identifica cada inicio. Las solicitudes repetidas devuelven el mismo entrenamiento; un índice parcial limita a uno el entrenamiento en curso por cliente. Se conservan también las claves alternativas que retoman ese entrenamiento.
- El cliente registra y corrige lo propio. El coach necesita relación vigente y alcances separados `workout_read`, `workout_write` o `workout_correct`; registrar y corregir requieren lectura. Iniciar requiere además lectura de planificación.
- El avance se guarda explícitamente. Finalizar preserva el original y registra actor y fecha. Corregir añade una revisión con motivo, actor y fecha sin sustituir el original. Las escrituras usan revisión observada y el bloqueo compartido con el consentimiento.
- El titular conserva lectura y corrección del historial al terminar una relación. El nuevo coach necesita consentimiento propio; la procedencia no concede acceso.

## Consecuencias

Una publicación posterior no modifica la prescripción de entrenamientos existentes. Dos pestañas no pueden sobrescribir silenciosamente la actividad. Las omisiones son explícitas y no se confunde la rutina prescrita con actividad realizada. La captura libre, el guardado automático y los dashboards quedan fuera de la Fase 3B.
