# ADR 008: declaración de admisión al piloto

Estado: implementado para pruebas con datos ficticios; verificación de admisión real pendiente de aprobación.

## Contexto

El piloto se dirige a personas adultas en México. Hace falta registrar una declaración explícita sin inferirla de una invitación, la fecha de nacimiento opcional o un permiso para compartir historial.

## Decisión

La activación requiere marcar **Declaro que soy una persona adulta**. El servidor transmite la versión fija `adults-mx-v1` por los metadatos administrativos transitorios de la activación. El trigger diferido de Auth comprueba esa versión y guarda la declaración junto con cuenta, cliente y canje, en la misma transacción. Falta de declaración o metadatos de usuario manipulados no pueden completar el alta mediante una invitación.

Las cuentas existentes pueden registrar la misma declaración desde su portal autenticado. La RPC no recibe un identificador de cliente ni un actor: ambos se derivan de la identidad verificada. Repetir la declaración conserva su fecha original. No se crean declaraciones retrospectivas automáticamente ni se deducen de actividad anterior.

`gym_private.adult_declarations` conserva versión, fecha, autor, método e invitación de origen cuando corresponde. Una FK compuesta exige que autor y titular sean la misma cuenta. No se concede lectura o DML directo ordinario; el titular consulta solo su declaración mediante una RPC acotada. El coach no puede confirmar ni leer declaraciones ajenas.

La declaración es distinta de verificar documentalmente la edad y de aprobar a una persona para un piloto real. No concede permisos de planificación, mediciones o entrenamientos. No se recopilan documentos de identidad, nacionalidad ni una fecha de nacimiento adicional. Las cuentas anteriores mantienen sus flujos de prueba; requieren revisar su admisión antes de un piloto real.

## Consecuencias

El texto material o alcance de la declaración debe evolucionar con una versión nueva y una migración nueva; no se reescriben declaraciones históricas. La conservación y las solicitudes sobre esta información quedan dentro de las decisiones de tratamiento de datos del piloto. El mecanismo de revisión de admisión por el responsable sigue pendiente antes de usar datos reales.
