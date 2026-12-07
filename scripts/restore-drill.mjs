import { execFile } from "node:child_process";
import { readFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import assert from "node:assert/strict";
const localContainer = "supabase_db_legacy-gym-app-local";
const name = "legacy-gym-restore-" + randomUUID();
const label = "legacy-gym.restore-drill";
let created = false;
let cleanupPromise;
let launchPromise;
let stage = "inicio";
const began = Date.now();
async function docker(args, input, timeout = 30000) {
  const child = execFile("docker", args, {
    timeout,
    maxBuffer: 16 * 1024 * 1024,
    encoding: "utf8",
  });
  child.stdout.setEncoding("utf8");
  child.stdin.on("error", () => {});
  if (input !== undefined) child.stdin.end(input);
  return new Promise((resolve, reject) => {
    let output = "";
    child.stdout.on("data", (chunk) => (output += chunk));
    child.on("error", () => reject(new Error("Docker no disponible")));
    child.on("close", (code) =>
      code === 0
        ? resolve(output)
        : reject(new Error("Operación Docker fallida")),
    );
  });
}
async function sql(database, query) {
  assert.ok(["drill_source", "drill_restored", "postgres"].includes(database));
  return docker(
    [
      "exec",
      "-i",
      name,
      "psql",
      "-X",
      "-qAt",
      "-v",
      "ON_ERROR_STOP=1",
      "-h",
      "/tmp",
      "-U",
      "postgres",
      "-d",
      database,
    ],
    query,
  );
}
function step(value) {
  stage = value;
  console.log("Restauración aislada: " + value);
}
async function visible(database, actor, table) {
  assert.ok(
    ["measurements", "workout_sessions", "planning_assignments"].includes(
      table,
    ),
  );
  const result = await sql(
    database,
    `begin; set local role authenticated; select set_config('request.jwt.claim.sub','50000000-0000-0000-0000-${actor}',true); select count(*) from gym_api.${table}; rollback;`,
  );
  return Number(result.trim().split("\n").at(-1));
}
async function cleanup() {
  if (!created) return;
  if (!cleanupPromise)
    cleanupPromise = (async () => {
      await launchPromise?.catch(() => {});
      const existing = await docker([
        "ps",
        "-aq",
        "--filter",
        "name=^/" + name + "$",
      ]);
      if (!existing.trim()) {
        created = false;
        return;
      }
      const value = await docker([
        "inspect",
        "--format",
        `{{index .Config.Labels "${label}"}}`,
        name,
      ]);
      if (value.trim() !== name)
        throw new Error("El contenedor no pertenece al simulacro");
      await docker(["rm", "--force", "--volumes", name]);
      created = false;
    })();
  return cleanupPromise;
}
for (const [signal, code] of [
  ["SIGINT", 130],
  ["SIGTERM", 143],
]) {
  process.once(signal, () => {
    cleanup()
      .catch(() => console.error("Revisa el contenedor aislado " + name))
      .finally(() => process.exit(code));
  });
}

async function drill() {
  step("leer únicamente esquema y nombres de roles del entorno local");
  // Never export data from the developer's database, inspect env, or dump role passwords.
  const image = (
    await docker(["inspect", "--format", "{{.Config.Image}}", localContainer])
  ).trim();
  if (!/^public\.ecr\.aws\/supabase\/postgres:17\.[0-9A-Za-z.]+$/.test(image))
    throw new Error("Imagen local no reconocida");
  const schema = await docker([
    "exec",
    localContainer,
    "pg_dump",
    "-U",
    "postgres",
    "-d",
    "postgres",
    "--schema-only",
    "--no-owner",
    "--schema=auth",
    "--schema=gym_api",
    "--schema=gym_private",
  ]);
  const roles = await docker([
    "exec",
    localContainer,
    "psql",
    "-X",
    "-qAt",
    "-U",
    "postgres",
    "-d",
    "postgres",
    "-c",
    "select 'CREATE ROLE '||quote_ident(rolname)||' NOLOGIN;' from pg_roles where rolname not like 'pg_%' and rolname<>'postgres' order by rolname",
  ]);
  step(
    "crear PostgreSQL desechable sin red, puertos ni volúmenes del proyecto",
  );
  launchPromise = docker([
    "run",
    "--pull=never",
    "--detach",
    "--name",
    name,
    "--label",
    label + "=" + name,
    "--network",
    "none",
    "--user",
    "postgres",
    "--cap-drop",
    "ALL",
    "--pids-limit",
    "128",
    "--memory",
    "512m",
    "--tmpfs",
    "/tmp:rw,noexec,nosuid,size=512m,mode=1777",
    "--entrypoint",
    "sh",
    image,
    "-c",
    "initdb -D /tmp/restore-data --auth=trust >/tmp/init.log 2>&1 && exec postgres -D /tmp/restore-data -c listen_addresses='' -c unix_socket_directories=/tmp",
  ]);
  created = true;
  await launchPromise;
  let ready = false;
  for (let i = 0; i < 40; i++) {
    try {
      await docker(
        ["exec", name, "pg_isready", "-h", "/tmp", "-U", "postgres"],
        undefined,
        2000,
      );
      ready = true;
      break;
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 250));
    }
  }
  if (!ready) throw new Error("PostgreSQL aislado no inició");
  await sql("postgres", roles);
  for (const database of ["drill_source", "drill_restored"]) {
    await docker([
      "exec",
      name,
      "createdb",
      "-h",
      "/tmp",
      "-U",
      "postgres",
      "--template=template0",
      database,
    ]);
    await sql(
      database,
      "create schema extensions; create extension pgcrypto with schema extensions;",
    );
  }
  await sql("drill_source", schema);
  step("cargar fixture ficticia y crear copia solo de ese fixture");
  await sql(
    "drill_source",
    await readFile(
      new URL("./restore-drill/fixture.sql", import.meta.url),
      "utf8",
    ),
  );
  assert.equal(
    await visible("drill_source", "000000000001", "measurements"),
    1,
  );
  const snapshot = await docker([
    "exec",
    name,
    "pg_dump",
    "-h",
    "/tmp",
    "-U",
    "postgres",
    "-d",
    "drill_source",
    "--no-owner",
    "--schema=auth",
    "--schema=gym_api",
    "--schema=gym_private",
  ]);
  // Simulate a confirmed revocation and transfer AFTER the snapshot.
  await sql(
    "drill_source",
    await readFile(
      new URL("./restore-drill/quarantine.sql", import.meta.url),
      "utf8",
    ),
  );
  await sql(
    "drill_source",
    "insert into gym_private.coach_client_relationships(client_id,coach_membership_id) values('53000000-0000-0000-0000-000000000001','52000000-0000-0000-0000-000000000002');",
  );
  assert.equal(
    await visible("drill_source", "000000000001", "measurements"),
    0,
  );
  step("restaurar copia antigua y comprobar el riesgo de permisos recuperados");
  await sql("drill_restored", snapshot);
  assert.equal(
    await visible("drill_restored", "000000000001", "measurements"),
    1,
  );
  assert.equal(
    Number(
      (
        await sql(
          "drill_restored",
          "select count(*) from gym_private.client_invitations where state='pending'",
        )
      ).trim(),
    ),
    1,
  );
  step(
    "poner en cuarentena relaciones y consentimientos antes de abrir acceso",
  );
  await sql(
    "drill_restored",
    await readFile(
      new URL("./restore-drill/quarantine.sql", import.meta.url),
      "utf8",
    ),
  );
  for (const table of [
    "measurements",
    "workout_sessions",
    "planning_assignments",
  ]) {
    assert.equal(await visible("drill_restored", "000000000001", table), 0);
    assert.equal(await visible("drill_restored", "000000000003", table), 0);
    assert.equal(await visible("drill_restored", "000000000004", table), 0);
    assert.equal(await visible("drill_restored", "000000000002", table), 1);
  }
  const preserved = await sql(
    "drill_restored",
    `select json_build_object(
 'adult_declarations',(select count(*) from gym_private.adult_declarations),
 'pending_invitations',(select count(*) from gym_private.client_invitations where state='pending'),
 'name',(select name from gym_api.workout_sessions),
 'original',(select original_value from gym_api.measurements),
 'corrected',(select new_value from gym_api.measurement_revisions),
 'prescribed',(select (prescription#>>'{blocks,0,items,0,target}')::int from gym_api.workout_sessions),
 'performed',(select (result#>>'{exercises,0,sets,0,reps}')::int from gym_api.workout_sessions),
 'revised',(select (result#>>'{exercises,0,sets,0,reps}')::int from gym_api.workout_revisions order by revision desc limit 1),
 'revisions',(select count(*) from gym_api.workout_revisions),
 'role_bypasses_rls',(select rolsuper or rolbypassrls from pg_roles where rolname='authenticated'))`,
  );
  assert.deepEqual(JSON.parse(preserved), {
    adult_declarations: 1,
    pending_invitations: 0,
    name: "Sesión ficticia",
    original: 75,
    corrected: 74,
    prescribed: 10,
    performed: 8,
    revised: 9,
    revisions: 2,
    role_bypasses_rls: false,
  });
  console.log(
    "Simulacro correcto: historial y revisiones conservados; accesos revocados bloqueados; titular conserva lectura.",
  );
  console.log(
    "Tiempo observado: " +
      Math.ceil((Date.now() - began) / 1000) +
      " s. No representa un RTO de producción.",
  );
}
try {
  await drill();
} catch {
  console.error(
    "Falló el simulacro en la etapa: " +
      stage +
      ". El entorno local no se modifica.",
  );
  process.exitCode = 1;
} finally {
  try {
    await cleanup();
  } catch {
    console.error(
      "No se pudo retirar el contenedor aislado " +
        name +
        ". Retíralo tras verificar su etiqueta.",
    );
    process.exitCode = 1;
  }
}
