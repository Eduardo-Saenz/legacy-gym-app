# Diagnóstico de Supabase en CI — PR #6

## Evidencia inicial

La ejecución de referencia es [47944015566](https://github.com/Eduardo-Saenz/legacy-gym-app/actions/runs/47944015566), job `database` 147064609009. El paso `Iniciar Supabase local` terminó con código 1 tras unos 104 segundos; su salida se redirigía a un archivo temporal que no se conservó. La reconstrucción y las pruebas posteriores fueron omitidas por ese fallo. El job `web` pasó.

La PR #5 tiene una ejecución exitosa: [47935993230](https://github.com/Eduardo-Saenz/legacy-gym-app/actions/runs/47935993230). Entre #5 y #6 no cambian workflow, versiones, lockfile, configuración, migraciones ni scripts de arranque. Esto no demuestra por sí solo una causa de infraestructura, pero no sustenta culpar al código de progreso.

## Diagnóstico seguro

El workflow ejecuta `scripts/ci/start-supabase.mjs` en lugar de redirigir el arranque a un log perdido. Conserva el código de salida de Supabase y todos los health checks. No reintenta automáticamente ni ignora fallos.

El script captura stdout/stderr en memoria y solo emite una proyección de diagnóstico: recursos del host, imágenes, estado, reinicios, OOM, health status y códigos/categorías de sondas. No escribe ni publica stdout/stderr, logs libres, Config.Env, Entrypoint, Cmd, cuerpos HTTP, credenciales ni filas de datos. Las categorías son indicios, no una declaración automática de causa raíz.

Durante el arranque toma muestras acotadas de los contenedores del proyecto para conservar estados anteriores a la limpieza automática del CLI. Si falla, sube únicamente `report.json` como artefacto con retención de tres días. Las pruebas `node --test scripts/ci/supabase-diagnostics.test.mjs` comprueban que mensajes con claves ficticias, JWT y correo no se exportan.

La herramienta se limita a CI. Para reproducción local necesita `CI=true`, una copia del proyecto con otro `project_id` y otros puertos, y `--workdir` apuntando a esa copia. Nunca debe ejecutarse contra la base de desarrollo para reconstruirla. La instancia de desarrollo y sus volúmenes se conservan.

## Estado del diagnóstico

Causa del fallo histórico **no determinada**: el log de arranque original no está disponible y la ejecución no tiene artefactos. El defecto confirmado y corregido es la pérdida del diagnóstico. No se actualizan dependencias ni se eliminan servicios o health checks como sustituto de evidencia.

## Resultado de la investigación — 14 de diciembre de 2026

La [ejecución instrumentada 49370751626](https://github.com/Eduardo-Saenz/legacy-gym-app/actions/runs/49370751626), del commit `473dc0ca881b27b3edd82b945405b8d58438522c`, completó correctamente `web` y `database`. Supabase arrancó en 144 segundos con código 0, sin OOM ni reinicios y con los servicios que exponen health checks saludables. El runner tenía aproximadamente 16 GiB de RAM y 43 % de disco ocupado. Pasaron la reconstrucción, las 52 comprobaciones pgTAP, las ocho pruebas de integración HTTP, el build y las pruebas de acceso. El job web también completó formato, lint, tipos, pruebas, build y E2E.

Durante `pnpm db:test`, después del arranque y la reconstrucción, la descarga de `public.ecr.aws/supabase/pg_prove:3.36` recibió `toomanyrequests: Rate exceeded`. El reintento existente del CLI se recuperó y las pruebas pasaron. Esto demuestra una incidencia transitoria del registro en esta ejecución, **no** la causa del fallo de arranque del 7 de diciembre. No se añadió un reintento propio.

Localmente se creó una copia desechable con el mismo CLI fijado (`2.75.0`), otro `project_id` y puertos 55320–55324. El arranque pasó en 27 segundos; también pasaron `db reset --local` y las 52 comprobaciones pgTAP. Se usaron imágenes disponibles en el host; esta reproducción no recrea las condiciones de red, caché ni runner del fallo histórico. No se ejecutaron los tests HTTP locales, que fijan los puertos de desarrollo: su validación completa se realizó en CI. La base de desarrollo no se reconstruyó ni se detuvo.

Pasaron las cuatro pruebas del proyector seguro y formato. Además, un comando ficticio de arranque con salida 23 y un marcador privado confirmó que el wrapper conserva el fallo, escribe el informe y clasifica `timeout` sin publicar el marcador. Es una prueba deliberada de la ruta de fallo, no una reproducción de la incidencia original. La subida del artefacto quedó omitida por diseño en la ejecución exitosa.

Quedan como hipótesis del fallo histórico problemas transitorios de descarga/red o un fallo de arranque/health check; no hay evidencia suficiente para seleccionar una. Las migraciones no cambiaron respecto de #5 y el fallo precedía al paso de reconstrucción. Una ejecución verde actual tampoco prueba que una causa intermitente haya desaparecido. Si vuelve a ocurrir, el informe permitirá discriminar recursos, descarga, Docker, salud y categorías de errores sin guardar salida libre. No se aplicó una corrección de comportamiento sin causa demostrada.

Los cambios se limitan a la rama de #6. Para propagarlos, revisar y trasladar primero a #7 y después a #8, conservando sus pasos propios de operaciones y admisión, y ejecutar CI en cada una. No fusionar ni modificar esas ramas como parte de este diagnóstico.
