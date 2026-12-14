# Inventario y decisiones previas al piloto

Público confirmado el 7 de diciembre de 2026: **solo personas adultas en México**. La aplicación registra una declaración explícita de mayoría de edad al activar o desde una cuenta existente. La revisión de admisión real sigue pendiente; una declaración no equivale a verificar documentalmente la edad. El entorno sigue limitado a datos ficticios.

## Datos existentes y acceso

| Grupo | Finalidad funcional actual | Acceso ordinario |
| --- | --- | --- |
| Correo y credenciales de Auth | Acceso, invitación y recuperación | Auth; el servidor usa interfaces acotadas. Contraseñas y tokens nunca se incluyen en logs o documentación. |
| Declaración de mayoría de edad, versión y fecha | Registrar la declaración de admisión del propio titular, separada del consentimiento de acceso | Registro privado con consulta acotada solo para el titular; autoría y fecha del servidor. |
| Nombre y fecha de nacimiento opcional | Ficha del cliente | Titular; coach con lectura o edición delegada según el alcance. La finalidad de la fecha de nacimiento debe confirmarse antes del piloto. |
| Peso y estatura, fechas y unidades | Historial y progreso descriptivo | Titular; coach con `measurement_read`. Escritura y corrección requieren sus permisos específicos. |
| Motivos y revisiones de medición | Trazabilidad de correcciones | Mismo acceso de lectura al historial; contenido restringido, sin duplicarlo en logs. |
| Prescripción y entrenamiento realizado | Entrega de rutinas y registro deportivo | Titular; coach actual según permisos de planificación y entrenamiento. El historial permanece bajo titularidad del cliente. |
| Notas y motivos del entrenamiento | Contexto de registro y corrección | Mismo acceso que su entrenamiento; su necesidad y límites deben revisarse antes del piloto. |
| Relaciones, consentimientos e invitaciones | Determinar acceso vigente y alta controlada | Titular y coach mediante operaciones acotadas; hashes de invitación y procedencia interna sin acceso ordinario. |
| Autoría y eventos de seguridad | Trazabilidad y comprobación de permisos | Persistencia y servidor con alcance restringido; no conceden acceso por sí solos. |
| Copias de seguridad | Recuperación del servicio | Operadores designados, acceso separado y restringido; heredan los requisitos de protección y eliminación. |

Los reproductores de YouTube/Vimeo cargan recursos de terceros al mostrarse. Antes del piloto se debe decidir cómo se informa y controla esa carga. La configuración `youtube-nocookie` no debe interpretarse como ausencia de comunicación con terceros.

## Decisiones que debe aprobar el responsable

- **Responsabilidad y acceso:** quién opera el piloto, quién atiende incidencias y solicitudes, y quién puede restaurar o autorizar una reapertura.
- **Admisión:** cómo se verifica el público adulto, qué evidencia mínima se necesita y quién la revisa. No usar la aceptación de una invitación como consentimiento para leer todo el historial.
- **Finalidades y minimización:** confirmar si se necesitan fecha de nacimiento, notas libres y motivos tal como existen, o reducir su captura antes de datos reales.
- **Alojamiento y correo:** elegir proveedor y región de procesamiento; público mexicano no equivale a una región de infraestructura ya seleccionada. Definir entrega de correo, dominios, entornos, claves y sesiones.
- **Información y autorizaciones:** revisar el contenido que verá el participante, los alcances separados y cómo revocar o finalizar su relación. Confirmar quién resuelve las solicitudes de datos.
- **Retención y baja:** acordar plazos por grupo de datos, tratamiento del historial al salir, eliminación de copias y cualquier excepción. No se propone un plazo automático ni una excepción legal sin esa decisión.
- **Recuperación:** acordar RPO, RTO, frecuencia de copias, conservación, acceso a claves y evidencia posterior a la copia para reconciliar revocaciones. Si falta esa evidencia, la restauración permanece en cuarentena.
- **Salida a piloto:** aprobar el entorno, la prueba aislada de recuperación y el uso de datos reales de forma explícita.

Este documento es un inventario de producto y operaciones, no establece por sí solo un aviso ni una política jurídica. No hay eliminación automática ni un piloto con datos reales habilitado por esta fase.
