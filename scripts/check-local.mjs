import { readdir, readFile } from "node:fs/promises";
import postgres from "postgres";
import { localSupabase } from "./local-supabase.mjs";

async function check() {
  const config = await readFile(
    new URL("../supabase/config.toml", import.meta.url),
    "utf8",
  );
  if (
    !/^enable_signup = false$/m.test(config) ||
    !/^enable_anonymous_sign_ins = false$/m.test(config)
  )
    throw new Error(
      "El registro público y las sesiones anónimas deben estar deshabilitados.",
    );
  const status = localSupabase();
  const db = postgres(status.DB_URL, { max: 1, connect_timeout: 5 });
  try {
    const files = (
      await readdir(new URL("../supabase/migrations/", import.meta.url))
    )
      .filter((name) => /^\d{14}_.+\.sql$/.test(name))
      .map((name) => name.slice(0, 14))
      .sort();
    const applied =
      await db`select version from supabase_migrations.schema_migrations order by version`;
    if (
      JSON.stringify(files) !==
      JSON.stringify(applied.map((row) => row.version))
    )
      throw new Error(
        "Las migraciones locales no coinciden con el repositorio.",
      );
    const [access] = await db`select
      (select count(*)::integer from pg_class c join pg_namespace n on n.oid=c.relnamespace
       where n.nspname='gym_api' and c.relkind='r' and not c.relrowsecurity) as without_rls,
      (select count(*)::integer from pg_class c join pg_namespace n on n.oid=c.relnamespace
       where n.nspname='gym_api' and c.relkind='r' and (has_table_privilege('authenticated',c.oid,'DELETE') or has_any_column_privilege('authenticated',c.oid,'INSERT,UPDATE'))) as direct_writes,
      (select count(*)::integer from pg_roles where rolname='authenticated' and (rolsuper or rolbypassrls)) as privileged_user,
      has_schema_privilege('anon','gym_api','USAGE') as anonymous_access,
      (select count(*)::integer from pg_class c join pg_namespace n on n.oid=c.relnamespace
       where n.nspname='gym_api' and c.relkind='v' and not coalesce('security_invoker=true'=any(c.reloptions),false)) as unsafe_views,
      (select count(*)::integer from pg_proc p join pg_namespace n on n.oid=p.pronamespace
       where n.nspname='gym_api' and has_function_privilege('anon',p.oid,'EXECUTE')) as anonymous_rpc`;
    if (Object.values(access).some((value) => value !== 0 && value !== false))
      throw new Error(
        "No pasó la comprobación de RLS, grants o roles. Ejecuta db:test antes de continuar.",
      );
    for (const [label, url] of [
      ["API local", status.API_URL + "/auth/v1/health"],
      ["Correo local", "http://127.0.0.1:54324"],
      ["Web local", "http://127.0.0.1:3000/api/v1/health"],
    ]) {
      const response = await fetch(url, {
        signal: AbortSignal.timeout(5000),
        redirect: "error",
      });
      if (!response.ok) throw new Error(label + " no está disponible.");
      await response.body?.cancel();
    }
    console.log(
      "Entorno local: migraciones, RLS, grants, roles, API, correo y web verificados.",
    );
  } finally {
    await db.end();
  }
}
try {
  await check();
} catch (error) {
  const safe =
    error instanceof Error &&
    /^(El registro|Las migraciones|No pasó|API local|Correo local|Web local)/.test(
      error.message,
    );
  console.error(
    safe
      ? error.message
      : "No se pudo comprobar el entorno local. Revisa Docker, db:start y dev:local.",
  );
  process.exitCode = 1;
}
