# Operación local y recuperación

## Antes de una sesión de pruebas

Desde la raíz del repositorio, usa Node.js y pnpm del README, Docker disponible, Supabase local activo y la web en `http://127.0.0.1:3000`. Usa cuentas `@example.invalid` y contenido ficticio.

```sh
corepack pnpm ops:check
corepack pnpm ops:restore:drill
```

`ops:check` solo consulta configuración, catálogos de PostgreSQL y disponibilidad. Falla si faltan migraciones, hay acceso ordinario que evita las políticas previstas o no responde alguno de los servicios. No demuestra por sí solo que todas las políticas sean correctas: complementa `db:test` y las pruebas de navegador.

`ops:restore:drill` tarda lo que requiera la fixture pequeña de ese equipo. No lo extrapoles al tamaño o tiempo de recuperación de un piloto. Necesita el contenedor `supabase_db_legacy-gym-app-local` y su imagen PostgreSQL 17 instalada. No admite URL remota ni un destino configurable.

Si el simulacro informa un error, revisa la etapa indicada. No ejecutes `db reset` para intentar solucionarlo ni publiques salidas completas de comandos de Auth o Docker. Repite tras corregir el entorno. Si quedó un contenedor `legacy-gym-restore-*` tras una caída abrupta, verifica que su etiqueta `legacy-gym.restore-drill` coincide con su nombre antes de retirarlo. Nunca uses un comando de borrado por patrón sobre los contenedores del proyecto.

## Recuperación de una cuenta ficticia

1. Abre **Olvidé mi contraseña** e introduce el correo ficticio.
2. La respuesta es genérica tanto para una cuenta recuperable como para otro correo. No uses la respuesta para inferir si una cuenta existe.
3. Abre el correo local en Mailpit y sigue el enlace usando `127.0.0.1`. Elegir la contraseña y enviar el formulario confirma el cambio; abrir el enlace por GET no lo hace.
4. Inicia sesión con la nueva contraseña y verifica el historial. La anterior y el enlace consumido deben ser rechazados.
5. Si falla o caduca, solicita otro correo. No edites hashes ni contraseñas directamente en la base ni copies enlaces a incidencias, logs o documentación.

La prueba de recuperación valida el cambio de contraseña y el consumo del enlace. No afirma que un JWT ya emitido quede invalidado de inmediato: la gestión y revocación de sesiones Auth es un requisito separado del despliegue y de la recuperación ante incidentes.

## Procedimiento de restauración antes de un piloto real

Este procedimiento describe el trabajo que deberá concretarse con el proveedor elegido. No autoriza a ejecutarlo sobre producción ni ofrece comandos de restauración para esa base.

1. **Aislar y autorizar:** identificar al responsable, la versión del esquema y el punto de recuperación. Mantener web, Data API, correo y trabajos externos cerrados. Elegir un destino nuevo y separado; no sobrescribir el origen.
2. **Validar la copia:** comprobar integridad, procedencia, cifrado y acceso restringido. Incluir el alcance de Auth y sus sesiones en el plan de recuperación. No reutilizar credenciales de producción en una vista previa ni exportar secretos a logs o artefactos de CI.
3. **Restaurar aislado:** recuperar en el destino y validar restricciones, versiones de rutinas, asignaciones, titularidad, originales y revisiones. Registrar únicamente el resultado operativo, sin valores personales.
4. **Cerrar accesos recuperados:** una copia anterior a una revocación puede reactivar relaciones, consentimientos o invitaciones. Reconciliar contra evidencia de seguridad confiable posterior a la copia. Si esa evidencia no existe, mantener suspendidas las relaciones y autorizaciones restauradas hasta verificar de nuevo identidad, relación y consentimiento. No reabrir por el simple hecho de que PostgreSQL haya iniciado.
5. **Reconciliar Auth:** revisar sesiones, credenciales y enlaces que puedan seguir vigentes en el entorno elegido; ejecutar la estrategia aprobada de revocación/rotación. La cuarentena SQL del simulacro no resuelve esta parte.
6. **Validar como usuario:** probar titular, coach anterior, coach nuevo y cliente ajeno con credenciales de usuario; verificar lectura, escritura, conteos y revisiones. Un resultado negativo debe mantener el destino aislado.
7. **Reabrir con aprobación:** comparar tiempos y pérdida de datos con RTO/RPO acordados, obtener autorización explícita y observar errores sin registrar cuerpos ni tokens. Si no pasa, conservar el origen y volver al estado aislado.

## Incidencias y mantenimiento

Ante una sospecha de exposición, suspende la operación afectada y conserva evidencia operativa restringida: versión, fecha UTC, etapa, resultado e identificador del incidente. Evita correos, nombres, valores de mediciones, motivos, contraseñas, tokens y cuerpos de solicitudes. No concedas acceso administrativo excepcional para sortear RLS.

Antes de cambios de esquema o permisos, revisa el diff, aplica migraciones nuevas en desarrollo y ejecuta las comprobaciones del README y el simulacro. Las restauraciones, eliminaciones, rotaciones de credenciales y despliegues reales requieren el procedimiento y autorización correspondientes.

Referencias técnicas: [pg_dump de PostgreSQL 17](https://www.postgresql.org/docs/17/app-pgdump.html) y [respaldo y restauración en Supabase](https://supabase.com/docs/guides/platform/migrating-within-supabase/backup-restore). El simulacro del repositorio es deliberadamente local y no reemplaza el procedimiento del proveedor.
