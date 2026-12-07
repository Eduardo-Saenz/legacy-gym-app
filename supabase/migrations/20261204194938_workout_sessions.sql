begin;
alter table gym_private.client_authorizations drop constraint client_authorizations_scope_check;
alter table gym_private.client_authorizations add constraint client_authorizations_scope_check
check(scope in ('client_record_read','client_profile_write','measurement_read','measurement_write',
'measurement_correct','planning_read','planning_assign','workout_read','workout_write','workout_correct'));
create or replace function gym_api.set_client_consent(target uuid, relationship uuid, scope_value text, allow boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if scope_value is null or allow is null or scope_value not in ('client_record_read', 'client_profile_write',
    'measurement_read', 'measurement_write', 'measurement_correct', 'planning_read', 'planning_assign', 'workout_read', 'workout_write', 'workout_correct') then
    raise exception 'Alcance no válido' using errcode = '22023';
  end if;
  perform 1 from gym_api.clients where id = target and profile_id = auth.uid() for update;
  if not found then raise exception 'Acceso denegado' using errcode = '42501'; end if;
  perform 1 from gym_private.coach_client_relationships as r
    join gym_api.coach_memberships as m on m.id = r.coach_membership_id
    where r.id = relationship and r.client_id = target and r.ended_at is null
      and r.started_at <= clock_timestamp() and m.ended_at is null for share of r, m;
  if not found then raise exception 'Relación no disponible' using errcode = '42501'; end if;
  if allow then
    insert into gym_private.client_authorizations (relationship_id, scope, valid_from)
    select relationship, scope_value, clock_timestamp() where not exists (
      select 1 from gym_private.client_authorizations as a
      where a.relationship_id = relationship and a.scope = scope_value and a.revoked_at is null
        and a.valid_from <= clock_timestamp() and (a.expires_at is null or a.expires_at > clock_timestamp())
    );
  else
    update gym_private.client_authorizations as a set revoked_at = greatest(clock_timestamp(), a.valid_from)
    where a.relationship_id = relationship and a.scope = scope_value and a.revoked_at is null;
  end if;
end
$$;



alter table gym_api.planning_assignments add unique(id,client_id);
create table gym_api.workout_sessions (
 id uuid primary key default gen_random_uuid(),
 client_id uuid not null references gym_api.clients,
 assignment_id uuid not null,
 assignment_revision integer not null,
 position integer not null check(position between 1 and 52),
 session_version_id uuid not null references gym_api.planning_session_versions,
 name text not null,
 prescription jsonb not null,
 result jsonb not null,
 revision integer not null default 0 check(revision>=0),
 request_key uuid not null,
 started_by uuid not null references gym_api.profiles,
 started_at timestamptz not null default clock_timestamp(),
 completed_at timestamptz,
 foreign key(assignment_id,client_id) references gym_api.planning_assignments(id,client_id),
 foreign key(assignment_id,assignment_revision) references gym_api.planning_assignment_revisions(assignment_id,revision),
 unique(client_id,request_key),
 check(completed_at is null or completed_at>=started_at)
);
create unique index workout_one_open on gym_api.workout_sessions(client_id) where completed_at is null;
create index workout_history on gym_api.workout_sessions(client_id,started_at desc);
create index workout_assignment on gym_api.workout_sessions(assignment_id,assignment_revision);
create index workout_session_version on gym_api.workout_sessions(session_version_id);
create table gym_private.workout_start_requests (
 client_id uuid not null references gym_api.clients,
 request_key uuid not null,
 workout_id uuid not null references gym_api.workout_sessions,
 requested_by uuid not null references gym_api.profiles,
 primary key(client_id,request_key)
);
create index workout_requests_session on gym_private.workout_start_requests(workout_id);
alter table gym_private.workout_start_requests enable row level security;
revoke all on gym_private.workout_start_requests from public,anon,authenticated,service_role;
create table gym_api.workout_revisions (
 workout_id uuid not null references gym_api.workout_sessions,
 revision integer not null check(revision>0),
 result jsonb not null,
 reason text not null check(length(btrim(reason)) between 1 and 300 and length(reason)<=300),
 recorded_by uuid not null references gym_api.profiles,
 recorded_at timestamptz not null default clock_timestamp(),
 primary key(workout_id,revision)
);
alter table gym_api.workout_sessions enable row level security;
alter table gym_api.workout_revisions enable row level security;
revoke all on gym_api.workout_sessions,gym_api.workout_revisions from public,anon,authenticated,service_role;
grant select on gym_api.workout_sessions,gym_api.workout_revisions to authenticated;
create policy workout_read on gym_api.workout_sessions for select to authenticated
using(gym_private.owns_client(client_id) or gym_private.has_client_scope(client_id,'workout_read'));
create policy workout_revision_read on gym_api.workout_revisions for select to authenticated
using(exists(select 1 from gym_api.workout_sessions w where w.id=workout_id));

create function gym_private.lock_workout_client(target uuid, required_scope text)
returns void language plpgsql security definer set search_path='' as $$
begin
 perform gym_private.lock_client_write(target,required_scope);
 if not gym_private.owns_client(target) and not gym_private.has_client_scope(target,'workout_read') then
  raise exception 'Acceso denegado' using errcode='42501';
 end if;
end $$;

create function gym_private.validate_workout(document jsonb, prescribed jsonb, finished boolean)
returns void language plpgsql set search_path='' as $$
declare
 b jsonb; i jsonb; e jsonb; s jsonb; bi integer:=0; ii integer; ei integer:=0;
 main text; compatible jsonb;
begin
 if document is null or octet_length(document::text)>750000
 or not gym_private.plan_keys(document,array['notes','exercises'])
 or not gym_private.plan_text(document->'notes',2000,false)
 or jsonb_typeof(document->'exercises') is distinct from 'array' then
 raise exception 'Registro no válido' using errcode='22023'; end if;
 for b in select value from jsonb_array_elements(prescribed->'blocks') loop
  bi:=bi+1; ii:=0;
  for i in select value from jsonb_array_elements(b->'items') loop
   ii:=ii+1; e:=document->'exercises'->ei; ei:=ei+1;
   if not gym_private.plan_keys(e,array['block','item','skipped','sets'])
   or e->'block' is distinct from to_jsonb(bi) or e->'item' is distinct from to_jsonb(ii)
   or jsonb_typeof(e->'skipped') is distinct from 'boolean'
   or jsonb_typeof(e->'sets') is distinct from 'array' then
    raise exception 'Ejercicio no válido' using errcode='22023'; end if;
   if jsonb_array_length(e->'sets')>60
   or ((e->>'skipped')::boolean and jsonb_array_length(e->'sets')<>0)
   or (finished and not (e->>'skipped')::boolean and jsonb_array_length(e->'sets')=0) then
    raise exception 'Registra series o marca el ejercicio como omitido' using errcode='22023'; end if;
   main:=i->>'mode'; compatible:=i->'exercise'->'metrics';
   for s in select value from jsonb_array_elements(e->'sets') loop
    if not gym_private.plan_keys(s,array['reps','seconds','load','distance']) then
     raise exception 'Serie no válida' using errcode='22023'; end if;
    if (finished and s->main='null'::jsonb)
    or (s->'reps'<>'null'::jsonb and (main<>'reps' or not gym_private.plan_number(s->'reps',1,500,true)))
    or (s->'seconds'<>'null'::jsonb and (main<>'seconds' or not gym_private.plan_number(s->'seconds',1,14400,true)))
    or (s->'load'<>'null'::jsonb and (not (compatible?'load') or not gym_private.plan_number(s->'load',0,1000,false)))
    or (s->'distance'<>'null'::jsonb and (not (compatible?'distance') or not gym_private.plan_number(s->'distance',1,1000000,false))) then
     raise exception 'Revisa las métricas realizadas de cada serie' using errcode='22023'; end if;
   end loop;
  end loop;
 end loop;
 if jsonb_array_length(document->'exercises')<>ei then
  raise exception 'Los ejercicios deben coincidir con la prescripción' using errcode='22023'; end if;
end $$;

create function gym_api.start_workout(target_client uuid, target_assignment uuid, expected_assignment integer,
 session_position integer, idempotency_key uuid)
returns uuid language plpgsql security definer set search_path='' as $$
declare w gym_api.workout_sessions%rowtype; a gym_api.planning_assignments%rowtype;
 v gym_api.planning_session_versions%rowtype; initial jsonb; exercises jsonb:='[]';
 b jsonb; i jsonb; bi integer:=0; ii integer; request_actor uuid;
begin
 perform gym_private.lock_workout_client(target_client,'workout_write');
 if idempotency_key is null then raise exception 'Falta identificador de solicitud' using errcode='22023'; end if;
 select s.* into w from gym_private.workout_start_requests r
 join gym_api.workout_sessions s on s.id=r.workout_id where r.client_id=target_client and r.request_key=idempotency_key;
 if found then
  select requested_by into request_actor from gym_private.workout_start_requests where client_id=target_client and request_key=idempotency_key;
  if w.assignment_id is distinct from target_assignment or w.assignment_revision is distinct from expected_assignment
   or w.position is distinct from session_position or request_actor is distinct from auth.uid() then
   raise exception 'La solicitud ya se usó para otro entrenamiento' using errcode='PT409'; end if;
  return w.id;
 end if;
 if not gym_private.owns_client(target_client) and not gym_private.has_client_scope(target_client,'planning_read') then
  raise exception 'Acceso denegado' using errcode='42501'; end if;
 select * into a from gym_api.planning_assignments where id=target_assignment and client_id=target_client for share;
 if not found or a.replaced_at is not null or not gym_private.planning_current(a.relationship_id) then
  raise exception 'Se requiere una asignación vigente' using errcode='42501'; end if;
 -- Keep relationship and membership live until commit, including for client-initiated starts.
 perform 1 from gym_private.coach_client_relationships r join gym_api.coach_memberships m on m.id=r.coach_membership_id
 where r.id=a.relationship_id and r.ended_at is null and m.ended_at is null for share of r,m;
 if not found then raise exception 'Se requiere una relación vigente' using errcode='42501'; end if;
 if a.revision is distinct from expected_assignment then raise exception 'La asignación cambió' using errcode='PT409'; end if;
 select s.* into v from gym_api.planning_assignment_revisions ar
 join gym_api.planning_program_sessions ps on ps.program_version_id=ar.program_version_id
 join gym_api.planning_session_versions s on s.id=ps.session_version_id
 where ar.assignment_id=a.id and ar.revision=a.revision and ps.position=session_position;
 if not found then raise exception 'Sesión no disponible' using errcode='42501'; end if;
 select * into w from gym_api.workout_sessions where client_id=target_client and completed_at is null;
 if found then
  if w.assignment_id=a.id and w.assignment_revision=a.revision and w.position=session_position then
   insert into gym_private.workout_start_requests values(target_client,idempotency_key,w.id,auth.uid());
   return w.id; end if;
  raise exception 'Ya hay un entrenamiento en curso. Retómalo antes de iniciar otro.' using errcode='PT409';
 end if;
 for b in select value from jsonb_array_elements(v.content->'blocks') loop
  bi:=bi+1; ii:=0;
  for i in select value from jsonb_array_elements(b->'items') loop
   ii:=ii+1;
   exercises:=exercises||jsonb_build_array(jsonb_build_object('block',bi,'item',ii,'skipped',false,'sets',
    (select jsonb_agg(jsonb_build_object('reps',null,'seconds',null,'load',null,'distance',null))
     from generate_series(1,(i->>'sets')::integer*(b->>'rounds')::integer))));
  end loop;
 end loop;
 initial:=jsonb_build_object('notes','','exercises',exercises);
 insert into gym_api.workout_sessions(client_id,assignment_id,assignment_revision,position,session_version_id,
 name,prescription,result,request_key,started_by)
 values(target_client,a.id,a.revision,session_position,v.id,v.name,v.content,initial,idempotency_key,auth.uid())
 returning id into w.id;
 insert into gym_private.workout_start_requests values(target_client,idempotency_key,w.id,auth.uid());
 return w.id;
end $$;

create function gym_api.save_workout_progress(target uuid, expected integer, document jsonb, finish boolean)
returns void language plpgsql security definer set search_path='' as $$
declare w gym_api.workout_sessions%rowtype; target_client uuid;
begin
 select client_id into target_client from gym_api.workout_sessions where id=target;
 if not found then raise exception 'Entrenamiento no disponible' using errcode='42501'; end if;
 perform gym_private.lock_workout_client(target_client,'workout_write');
 select * into w from gym_api.workout_sessions where id=target for update;
 if w.revision is distinct from expected or w.completed_at is not null then
  raise exception 'El entrenamiento cambió. Recarga la página.' using errcode='PT409'; end if;
 if finish is null then raise exception 'Estado no válido' using errcode='22023'; end if;
 perform gym_private.validate_workout(document,w.prescription,finish);
 update gym_api.workout_sessions set result=document,revision=revision+1,
 completed_at=case when finish then clock_timestamp() else null end where id=target;
 if finish then
  insert into gym_api.workout_revisions(workout_id,revision,result,reason,recorded_by)
   values(target,w.revision+1,document,'Finalización',auth.uid());
 end if;
end $$;

create function gym_api.correct_workout(target uuid, expected integer, document jsonb, explanation text)
returns void language plpgsql security definer set search_path='' as $$
declare w gym_api.workout_sessions%rowtype; target_client uuid;
begin
 select client_id into target_client from gym_api.workout_sessions where id=target;
 if not found then raise exception 'Entrenamiento no disponible' using errcode='42501'; end if;
 perform gym_private.lock_workout_client(target_client,'workout_correct');
 select * into w from gym_api.workout_sessions where id=target for update;
 if w.revision is distinct from expected or w.completed_at is null then
  raise exception 'El entrenamiento cambió. Recarga la página.' using errcode='PT409'; end if;
 if explanation is null or length(btrim(explanation)) not between 1 and 300 or length(explanation)>300 then
  raise exception 'Escribe un motivo de hasta 300 caracteres' using errcode='22023'; end if;
 perform gym_private.validate_workout(document,w.prescription,true);
 insert into gym_api.workout_revisions(workout_id,revision,result,reason,recorded_by)
 values(target,w.revision+1,document,btrim(explanation),auth.uid());
 update gym_api.workout_sessions set revision=revision+1 where id=target;
end $$;

revoke all on function gym_private.lock_workout_client(uuid,text),gym_private.validate_workout(jsonb,jsonb,boolean)
 from public,anon,authenticated,service_role;
revoke all on function gym_api.start_workout(uuid,uuid,integer,integer,uuid),
 gym_api.save_workout_progress(uuid,integer,jsonb,boolean),gym_api.correct_workout(uuid,integer,jsonb,text)
 from public,anon,authenticated,service_role;
grant execute on function gym_api.start_workout(uuid,uuid,integer,integer,uuid),
 gym_api.save_workout_progress(uuid,integer,jsonb,boolean),gym_api.correct_workout(uuid,integer,jsonb,text) to authenticated;
commit;
