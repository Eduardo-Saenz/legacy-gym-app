# Preparación del primer entorno alojado

## Siguiente entrega propuesta

Preparar primero un entorno privado de prueba con cuentas y datos ficticios, separado del entorno local y del futuro piloto real. Mantener Next.js y Supabase, ya usados por el producto; la selección de proveedor, región y correo permanece pendiente de aprobación. Esta revisión no crea recursos, contrata servicios ni autoriza un despliegue.

## Brechas concretas encontradas en el código

| Área | Comportamiento actual | Cambio necesario antes de alojar |
| --- | --- | --- |
| Origen web | `localOrigin()` solo acepta `127.0.0.1` en los puertos 3000 y 3100 | Configurar un origen HTTPS aprobado, sin derivarlo de encabezados del visitante |
| Supabase | URL local fija en `server/settings.ts` | Configuración validada por entorno y proyectos separados; claves solo en el almacén de secretos del proveedor |
| Invitaciones | Transporte HTTP a Mailpit | Transporte de correo aprobado, remitente verificado y modo de prueba restringido a destinatarios permitidos |
| Recuperación | Auth local y plantilla con enlace a la web local | Configurar correo y redirecciones exactas del entorno alojado; probar enlace único y rechazo de contraseña anterior |
| Base de datos | Migraciones y RLS probadas en Supabase local | Revisión y autorización para aplicar las migraciones al destino nuevo; volver a probar grants, RLS y Data API como usuario |
| Operación | `ops:check` comprueba únicamente la instancia local conocida | Crear comprobación específica del entorno elegido cuando haya un destino concreto, sin reutilizar privilegios de desarrollo |
| Restauración | Simulacro sin red y con fixture pequeña | Ensayar una copia y recuperación del destino, incluyendo Auth, sesiones y reconciliación de revocaciones |

No basta con cambiar `APP_ORIGIN` ni copiar las claves locales al proveedor: el código rechaza los orígenes externos y el transporte de correo sigue siendo local. Estas restricciones se mantienen hasta implementar y revisar la configuración del destino.

## Orden de trabajo

1. Aprobar proveedor, región, dominio de prueba y transporte de correo. Identificar quién administrará accesos y atenderá incidencias.
2. Implementar configuración del servidor y transporte con esos contratos concretos; pruebas deben rechazar URLs inseguras, configuración incompleta y mezcla de claves entre entornos. No añadir integraciones sin ese consumidor definido.
3. Preparar un destino privado nuevo con datos ficticios y correo restringido. Revisar variables del servidor y evitar secretos en bundle, logs o artefactos.
4. Obtener autorización de despliegue y de aplicación de migraciones a ese destino. Ejecutar los flujos de invitación, declaración, recuperación, mediciones, planificación, entrenamiento y progreso con sus pruebas negativas de permisos.
5. Acordar RPO/RTO y ejecutar la recuperación aislada de ese entorno. El tiempo de la fixture local no representa el tamaño ni el servicio del piloto.
6. Resolver admisión real, finalidades, retención y responsables del [inventario de datos](../pilot-data.md). Solo entonces solicitar aprobación para participantes y datos reales.

La siguiente revisión podrá evaluar un despliegue concreto, su correo y su recuperación. La aplicación local continúa siendo el entorno de validación hasta completar estos pasos.
