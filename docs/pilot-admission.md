# Declaración de admisión al piloto

## Flujo

El piloto se dirige a personas adultas en México. Para activar una invitación, la persona debe marcar **Declaro que soy una persona adulta**. El formulario y el servidor rechazan una activación sin confirmación; PostgreSQL vuelve a comprobar la versión que envió el servidor antes de confirmar la transacción de Auth.

El registro conserva la identidad del titular, la fecha del servidor, la versión y la invitación utilizada. Los metadatos de usuario editables no sirven como prueba y el metadato administrativo de la invitación se elimina tras el canje, como antes.

En cuentas existentes, **Admisión al piloto** permite registrar una declaración propia. Si ya existe, se muestra la fecha original. No puede registrarse a nombre de otro cliente ni duplicarse para reemplazar la fecha. No se dan por confirmadas las cuentas anteriores ni se bloquea su acceso al historial ficticio existente.

## Límites

Esto registra una declaración, no verifica documentalmente edad o residencia ni aprueba automáticamente la admisión real. No se incorporan datos de identidad adicionales ni se sustituye la decisión del responsable del piloto. Se mantienen las decisiones de tratamiento y de admisión pendientes del [inventario de datos](pilot-data.md).

Aceptar no concede al coach lectura o escritura de datos. Esos permisos siguen concediéndose y revocándose por separado. El coach no puede registrar una declaración por su cliente ni consultar esta información mediante sus permisos de ficha o historial.

## Prueba manual con cuentas ficticias

1. Como coach, invita a una persona ficticia y abre la invitación en Mailpit con otra sesión del navegador.
2. Completa correo y contraseña. Debe ser necesario confirmar la declaración para activar.
3. Tras activar, el portal muestra **Declaración de mayoría de edad registrada el…**.
4. En una cuenta ficticia anterior sin declaración, abre **Admisión al piloto**, confirma y comprueba la fecha guardada.
5. Cambia la contraseña por recuperación y verifica que la declaración continúa registrada.

La suite de base de datos prueba accesos anónimos y ajenos, confirmaciones falsas o ausentes, autoría, idempotencia y rechazo de metadatos de usuario manipulados. El navegador cubre la activación con declaración. El simulacro de restauración conserva su registro y sigue retirando el acceso restaurado de los coaches.

Para el detalle del contrato interno y los invariantes, consulta el [ADR 008](decisions/008-declaracion-de-admision-al-piloto.md). No se añaden endpoints HTTP ni dependencias; los formularios usan los adaptadores y la identidad del módulo de acceso.
