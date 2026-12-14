# Fase 4B: preparación operativa del piloto

## Estado y alcance

El público del primer piloto se confirmó el 7 de diciembre de 2026: **solo personas adultas en México**. Esto define el público, no la región de alojamiento ni una política de retención. La aplicación y esta fase siguen trabajando exclusivamente con datos ficticios en el entorno local.

La preparación técnica incorpora:

- `ops:check`: comprobación de migraciones, roles sin bypass de RLS, RLS en tablas expuestas, ausencia de DML directo, vistas con `security_invoker`, RPC sin acceso anónimo y disponibilidad de API, correo y web locales.
- `ops:restore:drill`: copia y restauración de una fixture ficticia en PostgreSQL aislado, con verificación de historial, originales, revisiones y permisos antes y después de la cuarentena.
- Prueba de recuperación de cuenta ampliada: tras cambiar la contraseña, Auth rechaza la contraseña anterior y la reutilización de la prueba de recuperación. Se conserva el historial y se inicia sesión con la nueva contraseña.
- Simulacro añadido al trabajo de base de datos de CI y procedimientos de operación, recuperación e inventario de datos.

No hay despliegue, cambios en producción, reseteos de la base del desarrollador ni copia de sus filas. No se modifican migraciones aplicadas ni se añaden dependencias.

## Restauración aislada y autorización

El simulacro copia únicamente DDL de `auth`, `gym_api` y `gym_private` y nombres de roles del contenedor local conocido. No lee contraseñas de roles, variables del contenedor ni datos de las tablas de origen. Usa la imagen de PostgreSQL 17 ya presente en esa instancia.

Crea un contenedor con nombre y etiqueta únicos, sin red, puertos publicados, credenciales reutilizadas ni volúmenes del proyecto. La base y la copia ficticia viven en memoria temporal del contenedor y del proceso; no se generan dumps en el repositorio. El contenedor se retira al terminar o recibir una interrupción atendible; una terminación forzada del proceso o del host requiere revisar posibles recursos temporales.

La prueba genera originales y revisiones de mediciones, una rutina versionada, una asignación y un entrenamiento finalizado y corregido. Toma una copia y, después, simula revocación y cambio de coach. Demuestra que restaurar solo la copia antigua recuperaría el acceso anterior.

Antes de considerar la base recuperada utilizable, aplica una cuarentena conservadora **solo en la base desechable restaurada**: revoca consentimientos, termina relaciones activas y revoca invitaciones pendientes. Comprueba que ambos coaches y otro cliente no ven el historial, mientras el titular conserva su lectura. Comprueba también peso original 75/corregido 74 y entrenamiento prescrito 10/realizado original 8/corregido 9, con las dos revisiones preservadas.

Las lecturas del simulacro usan `SET ROLE authenticated`, sin superusuario ni bypass, y el identificador ficticio que consume `auth.uid()`. No representan una emisión o validación criptográfica de JWT ni una recuperación completa de Supabase Auth. Esos accesos se prueban por separado en `db:test` y el flujo de navegador con JWT reales locales. El simulacro no certifica una restauración de producción ni establece RPO o RTO.

## Criterios para cerrar el piloto

| Condición | Estado |
| --- | --- |
| Público: personas adultas en México | Confirmado |
| Datos de desarrollo y simulacros ficticios | Implementado |
| Comprobación técnica local y restauración aislada | Implementado; repetir ante cambios de esquema o permisos |
| Recuperación de cuenta y rechazo de prueba reutilizada | Cubierto por navegador |
| Declaración de mayoría de edad | [Implementada](pilot-admission.md), con autor, fecha y versión; la verificación y aprobación de admisión real siguen pendientes |
| Responsable operativo y tratamiento de datos | Pendiente |
| Región/proveedor de alojamiento y correo real | Pendiente; URLs y transporte actuales son locales |
| Finalidad definitiva de fecha de nacimiento y notas | Pendiente antes de recopilar esos campos con datos reales |
| Retención, bajas y eliminación de copias | Pendiente |
| RPO, RTO, respaldo y evidencia de restauración del entorno elegido | Pendiente |
| Reconciliar revocaciones y sesiones Auth antes de reabrir una restauración | Procedimiento definido; integración y ensayo en el entorno elegido pendientes |
| Autorización para despliegue y piloto con datos reales | No otorgada en esta fase |

Consulta el [procedimiento operativo](operations/local-and-recovery.md) y el [inventario y decisiones de datos](pilot-data.md). La parte técnica local puede revisarse; el piloto real sigue condicionado a resolver las filas pendientes.

La [preparación del entorno alojado](operations/deployment-readiness.md) registra las restricciones actuales de URL y correo y el orden de los cambios necesarios antes de desplegar.
