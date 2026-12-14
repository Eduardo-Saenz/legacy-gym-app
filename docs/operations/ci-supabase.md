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

Causa del fallo histórico pendiente: el log de arranque original no está disponible. Se recogerá evidencia de una ejecución nueva antes de introducir una corrección de comportamiento. No se actualizan dependencias ni se eliminan servicios o health checks como sustituto del diagnóstico.
