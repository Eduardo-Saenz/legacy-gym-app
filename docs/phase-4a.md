# Fase 4A: progreso básico

## Alcance y cálculos

El cliente abre **Mi progreso** desde su portal. El coach abre **Progreso del cliente** desde la ficha de un cliente activo. La vista es de solo lectura y utiliza la identidad del usuario y RLS, sin acceso administrativo ni tablas, permisos o dependencias nuevas.

- **Total histórico:** cantidad de entrenamientos finalizados hasta el momento de consultar. Excluye los que están en curso. Corregir un entrenamiento no aumenta el total.
- **Esta semana y semana anterior:** sesiones finalizadas en cada semana según su fecha de finalización. No se usa la fecha de inicio ni la de corrección.
- **Frecuencia semanal:** ocho semanas de lunes a domingo, incluida la actual. Las semanas sin sesiones muestran cero. La semana actual está identificada como parcial. Se utiliza `America/Mexico_City` para que cliente y coach vean los mismos límites.
- **Peso y estatura:** historial completo por fecha de medición, con la última revisión aplicada. Las correcciones actualizan el valor del registro original; no se cuentan como otra medición. Cuando coinciden las fechas, se ordena por fecha de captura e identificador.
- **Último registro y cambio:** valor de la medición más reciente y diferencia frente al primero. La diferencia es descriptiva, sin calificarla como mejora o deterioro.

Con dos o más mediciones se muestra una gráfica por métrica, con fechas y unidades. El eje vertical se ajusta al rango de valores y se indica expresamente. Una tabla desplegable permite consultar los valores exactos y las gráficas tienen título y descripción accesibles. Sin registros se muestra un estado vacío; con un registro se muestra su valor y se solicita otro para representar la evolución.

## Autorización y privacidad

El coach consulta la sección de entrenamientos únicamente con `workout_read` y la sección de mediciones únicamente con `measurement_read`, además de relación y membresía vigentes. Cada sección se controla por separado. Si falta un permiso, se muestra que falta autorización, sin presentar un cero que pueda confundirse con ausencia de actividad.

No se crea un permiso de progreso que permita eludir el acceso a los datos fuente. La consulta utiliza el mismo JWT y las políticas existentes, también para el conteo del historial. El servidor comprueba al cliente objetivo y deniega identificadores ajenos o manipulados. Los datos se obtienen sin caché y las acciones de registro, corrección y consentimiento invalidan las rutas de progreso correspondientes. La revocación se refleja en la siguiente consulta.

El módulo de progreso solo solicita los campos de fechas y valores necesarios; excluye notas, motivos de corrección, prescripciones y autoría. Las lecturas se paginan para evitar truncar historiales por el límite de filas de la Data API.

## Prueba manual

1. Como cliente, abre **Mi progreso**. Con una cuenta sin actividad deben aparecer el total cero y las mediciones vacías.
2. Guarda un entrenamiento en curso: todavía no debe contarse. Finalízalo y vuelve a progreso: debe aparecer en el total y en su semana.
3. Registra peso o estatura en dos fechas distintas. Revisa la gráfica y la tabla. Corrige un registro y comprueba que cambie su valor sin añadir otra fecha.
4. Como cliente, concede al coach solo lectura de mediciones. En **Progreso del cliente**, el coach debe ver peso y estatura, pero no los totales de entrenamientos.
5. Concede también lectura de entrenamientos y comprueba el total. Revoca cada lectura por separado y recarga el coach: solo debe desaparecer la sección correspondiente. El cliente conserva ambas vistas.

## Validación y siguiente bloque

Las pruebas unitarias cubren límites de semana en Ciudad de México, cambio de año, semanas vacías, datos futuros y revisiones de mediciones fuera de orden. El recorrido de navegador verifica los conteos tras corregir entrenamientos, el peso corregido, la gráfica, los permisos parciales y su revocación, además de rechazar identificadores ajenos.

El build se valida con Webpack por la limitación de puertos de Turbopack en este entorno. Continúan aplicando las comprobaciones del README.

La [Fase 4B](phase-4b.md) incorpora procedimientos y un simulacro local de recuperación y restauración. La configuración de despliegue y las decisiones previas a datos reales siguen pendientes. La Fase 4A no incluye estadísticas avanzadas, objetivos, recomendaciones de salud ni administración de organizaciones.
