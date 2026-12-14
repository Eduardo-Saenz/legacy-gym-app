begin;
create extension if not exists pgtap with schema extensions;
set local search_path = gym_api, gym_private, extensions, public;
select no_plan();
select ok(c.relrowsecurity, 'RLS: ' || c.relname)
from pg_class c join pg_namespace n on n.oid=c.relnamespace
where n.nspname='gym_api' and c.relname like 'planning_%' and c.relkind='r';
select ok(not has_table_privilege('authenticated',c.oid,'INSERT,UPDATE,DELETE'), 'Sin DML directo: ' || c.relname)
from pg_class c join pg_namespace n on n.oid=c.relnamespace
where n.nspname='gym_api' and c.relname like 'planning_%' and c.relkind='r';
select ok(not has_function_privilege('anon',p.oid,'EXECUTE'), 'RPC sin acceso anónimo: ' || p.proname)
from pg_proc p join pg_namespace n on n.oid=p.pronamespace
where n.nspname='gym_api' and p.proname like '%planning%';
select ok('security_invoker=true'=any(reloptions), 'La vista de estado respeta RLS') from pg_class where oid='gym_api.planning_assignment_status'::regclass;
select * from finish();
rollback;
