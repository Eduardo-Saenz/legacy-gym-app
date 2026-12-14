begin;

create function gym_private.planning_member(member uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from gym_api.coach_memberships
    where id = member and coach_id = auth.uid() and ended_at is null)
$$;

create function gym_private.planning_relation(relation uuid, target uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from gym_private.coach_client_relationships r
    join gym_api.coach_memberships m on m.id = r.coach_membership_id
    where r.id = relation and r.client_id = target and r.ended_at is null
      and r.started_at <= statement_timestamp() and m.ended_at is null
      and m.coach_id = auth.uid())
$$;

create function gym_private.planning_library(member uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from gym_private.coach_client_relationships r
    join gym_api.coach_memberships m on m.id = r.coach_membership_id
    join gym_api.clients c on c.id = r.client_id
    where m.id = member and m.ended_at is null and r.ended_at is null
      and r.started_at <= statement_timestamp() and c.profile_id = auth.uid())
$$;

create function gym_private.plan_text(value jsonb, maximum integer, required boolean)
returns boolean language sql immutable set search_path = '' as $$
  select coalesce(jsonb_typeof(value) = 'string' and length(value #>> '{}') <= maximum
    and (not required or length(btrim(value #>> '{}')) > 0), false)
$$;

create function gym_private.plan_number(value jsonb, minimum numeric, maximum numeric, whole boolean)
returns boolean language sql immutable set search_path = '' as $$
  select case when jsonb_typeof(value) = 'number' then
    (value #>> '{}')::numeric between minimum and maximum
    and (not whole or (value #>> '{}')::numeric = trunc((value #>> '{}')::numeric))
    else false end
$$;

create function gym_private.plan_keys(value jsonb, keys text[])
returns boolean language sql immutable set search_path = '' as $$
  select case when jsonb_typeof(value) = 'object' then value ?& keys and value - keys = '{}'::jsonb
    else false end
$$;

create table gym_api.planning_exercises (
  id uuid primary key default gen_random_uuid(),
  membership_id uuid not null references gym_api.coach_memberships,
  name text not null check (length(btrim(name)) between 1 and 120 and length(name) <= 120),
  description text not null check (length(description) <= 2000),
  technique text not null check (length(btrim(technique)) between 1 and 4000 and length(technique) <= 4000),
  equipment text not null check (length(equipment) <= 500),
  category text not null check (category in ('strength','cardio','mobility')),
  metrics text[] not null check (cardinality(metrics) between 1 and 6 and
    array_position(metrics, null) is null and
    metrics <@ array['sets','reps','load','seconds','distance','rest'] and
    metrics && array['reps','seconds']),
  video_url text check (video_url ~ '^https://(www[.]youtube[.]com/watch[?]v=[A-Za-z0-9_-]{11}|youtu[.]be/[A-Za-z0-9_-]{11}|vimeo[.]com/[0-9]{1,15})$'),
  published boolean not null default false,
  archived boolean not null default false,
  revision integer not null default 1
);

create table gym_api.planning_templates (
  id uuid primary key default gen_random_uuid(),
  membership_id uuid not null references gym_api.coach_memberships,
  name text not null check (length(btrim(name)) between 1 and 120 and length(name) <= 120),
  draft jsonb not null,
  revision integer not null default 1,
  latest_version integer not null default 0,
  copied_from uuid
);

create table gym_api.planning_session_versions (
  id uuid primary key default gen_random_uuid(),
  template_id uuid not null references gym_api.planning_templates,
  version integer not null,
  name text not null,
  content jsonb not null,
  author_id uuid not null references gym_api.profiles,
  published_at timestamptz not null default clock_timestamp(),
  unique(template_id, version)
);
alter table gym_api.planning_templates add foreign key (copied_from)
  references gym_api.planning_session_versions;

create table gym_api.planning_programs (
  id uuid primary key default gen_random_uuid(),
  membership_id uuid not null references gym_api.coach_memberships,
  client_id uuid references gym_api.clients,
  latest_version integer not null default 0
);

create table gym_api.planning_program_versions (
  id uuid primary key default gen_random_uuid(),
  program_id uuid not null references gym_api.planning_programs,
  version integer not null,
  name text not null check (length(btrim(name)) between 1 and 120 and length(name) <= 120),
  weekly_frequency integer not null check (weekly_frequency between 1 and 7),
  author_id uuid not null references gym_api.profiles,
  published_at timestamptz not null default clock_timestamp(),
  unique(program_id, version)
);

create table gym_api.planning_program_sessions (
  program_version_id uuid not null references gym_api.planning_program_versions,
  position integer not null check (position between 1 and 52),
  session_version_id uuid not null references gym_api.planning_session_versions,
  suggested_on date check (suggested_on between date '1900-01-01' and date '2199-12-31'),
  primary key(program_version_id, position)
);

alter table gym_private.coach_client_relationships add unique (id, client_id);
create table gym_api.planning_assignments (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references gym_api.clients,
  relationship_id uuid not null,
  revision integer not null default 1,
  replaced_at timestamptz,
  foreign key(relationship_id, client_id) references gym_private.coach_client_relationships(id, client_id)
);
create unique index planning_assignment_slot on gym_api.planning_assignments(client_id)
  where replaced_at is null;

create table gym_api.planning_assignment_revisions (
  assignment_id uuid not null references gym_api.planning_assignments,
  revision integer not null,
  program_version_id uuid not null references gym_api.planning_program_versions,
  author_id uuid not null references gym_api.profiles,
  created_at timestamptz not null default clock_timestamp(),
  primary key(assignment_id, revision)
);

-- The client sees an assignment as current only while its original relationship is active.
create function gym_private.planning_current(relation uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from gym_private.coach_client_relationships r
    join gym_api.coach_memberships m on m.id = r.coach_membership_id
    where r.id = relation and r.ended_at is null and r.started_at <= statement_timestamp()
      and m.ended_at is null)
$$;

create view gym_api.planning_assignment_status with (security_invoker = true) as
  select id, client_id, relationship_id, revision,
    replaced_at is null and gym_private.planning_current(relationship_id) as current
  from gym_api.planning_assignments;

alter table gym_api.planning_exercises enable row level security;
alter table gym_api.planning_templates enable row level security;
alter table gym_api.planning_session_versions enable row level security;
alter table gym_api.planning_programs enable row level security;
alter table gym_api.planning_program_versions enable row level security;
alter table gym_api.planning_program_sessions enable row level security;
alter table gym_api.planning_assignments enable row level security;
alter table gym_api.planning_assignment_revisions enable row level security;

create policy planning_exercise_read on gym_api.planning_exercises for select to authenticated
  using (gym_private.planning_member(membership_id) or
    (published and not archived and gym_private.planning_library(membership_id)));
create policy planning_template_read on gym_api.planning_templates for select to authenticated
  using (gym_private.planning_member(membership_id));
create policy planning_assignment_read on gym_api.planning_assignments for select to authenticated
  using (gym_private.owns_client(client_id) or gym_private.planning_relation(relationship_id, client_id));
create policy planning_revision_read on gym_api.planning_assignment_revisions for select to authenticated
  using (exists (select 1 from gym_api.planning_assignments a where a.id = assignment_id));
create policy planning_program_read on gym_api.planning_programs for select to authenticated
  using (gym_private.planning_member(membership_id));
create policy planning_program_version_read on gym_api.planning_program_versions for select to authenticated
  using (exists (select 1 from gym_api.planning_programs p where p.id = program_id)
    or exists (select 1 from gym_api.planning_assignment_revisions a where a.program_version_id = id));
create policy planning_program_session_read on gym_api.planning_program_sessions for select to authenticated
  using (exists (select 1 from gym_api.planning_program_versions p where p.id = program_version_id));
create policy planning_session_read on gym_api.planning_session_versions for select to authenticated
  using (exists (select 1 from gym_api.planning_templates t where t.id = template_id)
    or exists (select 1 from gym_api.planning_program_sessions p where p.session_version_id = id));

-- Writes are exclusively through bounded RPCs. No role receives direct DML.
grant select on gym_api.planning_exercises, gym_api.planning_templates,
  gym_api.planning_session_versions, gym_api.planning_programs, gym_api.planning_program_versions,
  gym_api.planning_program_sessions, gym_api.planning_assignments,
  gym_api.planning_assignment_revisions, gym_api.planning_assignment_status to authenticated;
grant execute on function gym_private.planning_member(uuid), gym_private.planning_relation(uuid,uuid),
  gym_private.planning_library(uuid), gym_private.planning_current(uuid) to authenticated;

create function gym_private.lock_planning_member(member uuid)
returns void language plpgsql set search_path = '' as $$
begin
  perform 1 from gym_api.coach_memberships where id = member and coach_id = auth.uid()
    and ended_at is null for share;
  if not found then raise exception 'Membresía no disponible' using errcode = '42501'; end if;
end
$$;

create function gym_api.save_planning_exercise(member uuid, target uuid, expected integer,
  exercise_name text, exercise_description text, instructions text, material text, exercise_category text,
  compatible text[], video text, visible boolean, archive boolean)
returns uuid language plpgsql security definer set search_path = '' as $$
begin
  perform gym_private.lock_planning_member(member);
  if target is null then
    insert into gym_api.planning_exercises(membership_id,name,description,technique,equipment,category,metrics,video_url,published,archived)
      values (member,exercise_name,exercise_description,instructions,material,exercise_category,compatible,video,visible,archive)
      returning id into target;
  else
    perform 1 from gym_api.planning_exercises where id = target and membership_id = member for update;
    if not found then raise exception 'Ejercicio no disponible' using errcode = '42501'; end if;
    update gym_api.planning_exercises set name=exercise_name,description=exercise_description,
      technique=instructions,equipment=material,category=exercise_category,metrics=compatible,
      video_url=video,published=visible,archived=archive,revision=revision+1
      where id=target and revision=expected;
    if not found then raise exception 'El ejercicio cambió' using errcode = 'PT409'; end if;
  end if;
  return target;
end
$$;

-- Validate the input document and freeze catalog fields in a separate output document.
-- Unchanged exercise references can reuse the trusted snapshot of the source version.
create function gym_private.freeze_planning_session(member uuid, document jsonb, source jsonb)
returns jsonb language plpgsql set search_path = '' as $$
declare
  block jsonb;
  item jsonb;
  result_blocks jsonb := '[]';
  result_items jsonb;
  exercise_id uuid;
  snapshot jsonb;
  compatible jsonb;
  circuit boolean;
begin
  if octet_length(document::text) > 65536
    or not gym_private.plan_keys(document, array['schemaVersion','objective','blocks'])
    or document->'schemaVersion' <> '1'::jsonb
    or not gym_private.plan_text(document->'objective',1000,true)
    or jsonb_typeof(document->'blocks') <> 'array' then
    raise exception 'Sesión no válida' using errcode = '22023';
  end if;
  if jsonb_array_length(document->'blocks') not between 1 and 12 then
    raise exception 'La sesión requiere de 1 a 12 bloques' using errcode = '22023';
  end if;
  for block in select value from jsonb_array_elements(document->'blocks') loop
    if not gym_private.plan_keys(block, array['kind','name','notes','rounds','exerciseRest','roundRest','items'])
      or block->>'kind' is null or block->>'kind' not in ('standard','circuit')
      or not gym_private.plan_text(block->'name',120,true)
      or not gym_private.plan_text(block->'notes',1000,false)
      or not gym_private.plan_number(block->'exerciseRest',0,3600,true)
      or not gym_private.plan_number(block->'roundRest',0,3600,true)
      or jsonb_typeof(block->'items') <> 'array' then
      raise exception 'Bloque no válido' using errcode = '22023';
    end if;
    circuit := block->>'kind' = 'circuit';
    if not gym_private.plan_number(block->'rounds',1,case when circuit then 30 else 1 end,true)
      or (not circuit and block->'roundRest' <> '0'::jsonb)
      or jsonb_array_length(block->'items') not between 1 and 16 then
      raise exception 'Revisa las rondas y ejercicios del bloque' using errcode = '22023';
    end if;
    result_items := '[]';
    for item in select value from jsonb_array_elements(block->'items') loop
      if not gym_private.plan_keys(item, array['exerciseId','mode','target','sets','setRest','load','distance','notes'])
        or not gym_private.plan_text(item->'exerciseId',36,true)
        or item->>'mode' is null or item->>'mode' not in ('reps','seconds')
        or not gym_private.plan_number(item->'target',1,case when item->>'mode'='reps' then 500 else 14400 end,true)
        or not gym_private.plan_number(item->'sets',1,case when circuit then 1 else 30 end,true)
        or not gym_private.plan_number(item->'setRest',0,3600,true)
        or (item->'sets' = '1'::jsonb and item->'setRest' <> '0'::jsonb)
        or (item->'load' <> 'null'::jsonb and not gym_private.plan_number(item->'load',0,1000,false))
        or (item->'distance' <> 'null'::jsonb and not gym_private.plan_number(item->'distance',1,1000000,false))
        or not gym_private.plan_text(item->'notes',1000,false) then
        raise exception 'Objetivo de ejercicio no válido' using errcode = '22023';
      end if;
      exercise_id := (item->>'exerciseId')::uuid;
      select e.value->'exercise' into snapshot
        from jsonb_array_elements(source->'blocks') b
        cross join lateral jsonb_array_elements(b.value->'items') e
        where e.value->>'exerciseId' = exercise_id::text limit 1;
      if snapshot is null then
        select jsonb_build_object('name', e.name, 'description', e.description, 'technique', e.technique,
          'equipment', e.equipment, 'category', e.category, 'metrics', e.metrics, 'videoUrl', e.video_url)
          into snapshot from gym_api.planning_exercises e where e.id=exercise_id
          and e.membership_id=member and not e.archived for share;
      end if;
      if snapshot is null then raise exception 'Ejercicio no disponible' using errcode = '42501'; end if;
      compatible := snapshot->'metrics';
      if not (compatible ? (item->>'mode'))
        or (item->'sets' <> '1'::jsonb and not (compatible ? 'sets'))
        or (item->'setRest' <> '0'::jsonb and not (compatible ? 'rest'))
        or (item->'load' <> 'null'::jsonb and not (compatible ? 'load'))
        or (item->'distance' <> 'null'::jsonb and not (compatible ? 'distance')) then
        raise exception 'El ejercicio no admite una métrica indicada' using errcode = '22023';
      end if;
      result_items := result_items || jsonb_build_array(item || jsonb_build_object('exercise',snapshot));
    end loop;
    result_blocks := result_blocks || jsonb_build_array(block || jsonb_build_object('items',result_items));
  end loop;
  return document || jsonb_build_object('blocks',result_blocks);
end
$$;

create function gym_api.save_planning_template(member uuid, target uuid, expected integer,
  template_name text, document jsonb, publish boolean, copy_version uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  template gym_api.planning_templates%rowtype;
  source jsonb;
  frozen jsonb;
begin
  perform gym_private.lock_planning_member(member);
  if target is not null then
    select * into template from gym_api.planning_templates where id=target and membership_id=member for update;
    if not found then raise exception 'Plantilla no disponible' using errcode = '42501'; end if;
    if expected is distinct from template.revision then
      raise exception 'La plantilla cambió' using errcode = 'PT409';
    end if;
    source := template.draft;
  elsif copy_version is not null then
    select v.content into source from gym_api.planning_session_versions v
      join gym_api.planning_templates t on t.id=v.template_id
      where v.id=copy_version and t.membership_id=member;
    if not found then raise exception 'Versión no disponible' using errcode = '42501'; end if;
  end if;
  frozen := gym_private.freeze_planning_session(member,document,source);
  if target is null then
    insert into gym_api.planning_templates(membership_id,name,draft,copied_from,latest_version)
      values(member,template_name,frozen,copy_version,case when publish then 1 else 0 end)
      returning * into template;
  else
    update gym_api.planning_templates set name=template_name,draft=frozen,revision=revision+1,
      latest_version=latest_version+case when publish then 1 else 0 end where id=target returning * into template;
  end if;
  if publish then
    insert into gym_api.planning_session_versions(template_id,version,name,content,author_id)
      values(template.id,template.latest_version,template.name,frozen,auth.uid());
  end if;
  return template.id;
end
$$;

create function gym_api.publish_planning_program(member uuid,target uuid,expected integer,
  program_name text,frequency integer, entries jsonb, personal_client uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  program gym_api.planning_programs%rowtype;
  published uuid;
  entry jsonb;
  position integer := 0;
  session_id uuid;
  suggested date;
begin
  perform gym_private.lock_planning_member(member);
  if entries is null or jsonb_typeof(entries) <> 'array' or octet_length(entries::text)>10000 then
    raise exception 'Secuencia no válida' using errcode = '22023';
  end if;
  if jsonb_array_length(entries) not between 1 and 52 then
    raise exception 'El programa requiere de 1 a 52 sesiones' using errcode = '22023';
  end if;
  if personal_client is not null then
    perform 1 from gym_private.coach_client_relationships
      where client_id=personal_client and coach_membership_id=member and ended_at is null
      and started_at<=clock_timestamp() for share;
    if not found then raise exception 'Cliente no disponible' using errcode = '42501'; end if;
  end if;
  if target is null then
    insert into gym_api.planning_programs(membership_id,client_id,latest_version)
      values(member,personal_client,1) returning * into program;
  else
    select * into program from gym_api.planning_programs where id=target and membership_id=member for update;
    if not found or personal_client is distinct from program.client_id then
      raise exception 'Programa no disponible' using errcode = '42501';
    end if;
    if expected is distinct from program.latest_version then
      raise exception 'El programa cambió' using errcode = 'PT409';
    end if;
    update gym_api.planning_programs set latest_version=latest_version+1 where id=target returning * into program;
  end if;
  insert into gym_api.planning_program_versions(program_id,version,name,weekly_frequency,author_id)
    values(program.id,program.latest_version,program_name,frequency,auth.uid()) returning id into published;
  for entry in select value from jsonb_array_elements(entries) loop
    if not gym_private.plan_keys(entry,array['sessionVersionId','suggestedOn'])
      or not gym_private.plan_text(entry->'sessionVersionId',36,true)
      or (entry->'suggestedOn'<>'null'::jsonb and
        (not gym_private.plan_text(entry->'suggestedOn',10,true) or entry->>'suggestedOn' !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$')) then
      raise exception 'Sesión del programa no válida' using errcode = '22023';
    end if;
    session_id := (entry->>'sessionVersionId')::uuid;
    suggested := (entry->>'suggestedOn')::date;
    perform 1 from gym_api.planning_session_versions v join gym_api.planning_templates t on t.id=v.template_id
      where v.id=session_id and t.membership_id=member;
    if not found then raise exception 'Sesión no disponible' using errcode = '42501'; end if;
    position := position+1;
    insert into gym_api.planning_program_sessions values(published,position,session_id,suggested);
  end loop;
  return program.id;
end
$$;

create function gym_api.assign_planning_program(target_client uuid, program_version uuid,
  observed_assignment uuid, observed_revision integer, replace_existing boolean)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  relationship uuid;
  member uuid;
  target_member uuid;
  personal_client uuid;
  assignment gym_api.planning_assignments%rowtype;
begin
  -- Serialize all assignment operations and check the live relationship while holding its lock.
  perform 1 from gym_api.clients where id=target_client for update;
  select r.id,m.id into relationship,member from gym_private.coach_client_relationships r
    join gym_api.coach_memberships m on m.id=r.coach_membership_id
    where r.client_id=target_client and r.ended_at is null and r.started_at<=clock_timestamp()
    and m.coach_id=auth.uid() and m.ended_at is null for share of r,m;
  if not found then raise exception 'Cliente no disponible' using errcode = '42501'; end if;
  select p.membership_id,p.client_id into target_member,personal_client
    from gym_api.planning_program_versions v join gym_api.planning_programs p on p.id=v.program_id
    where v.id=program_version;
  if not found or target_member<>member or (personal_client is not null and personal_client<>target_client) then
    raise exception 'Programa no disponible' using errcode = '42501';
  end if;
  select * into assignment from gym_api.planning_assignments
    where client_id=target_client and replaced_at is null for update;
  if assignment.relationship_id is distinct from relationship then
    -- A previous relationship cannot occupy the new coach's current slot.
    update gym_api.planning_assignments set replaced_at=clock_timestamp() where id=assignment.id;
    assignment := null;
  end if;
  if observed_assignment is distinct from assignment.id or observed_revision is distinct from assignment.revision then
    raise exception 'La asignación cambió' using errcode = 'PT409';
  end if;
  if replace_existing and assignment.id is not null then
    update gym_api.planning_assignments set replaced_at=clock_timestamp() where id=assignment.id;
    assignment := null;
  end if;
  if assignment.id is null then
    insert into gym_api.planning_assignments(client_id,relationship_id) values(target_client,relationship)
      returning * into assignment;
  else
    update gym_api.planning_assignments set revision=revision+1 where id=assignment.id returning * into assignment;
  end if;
  insert into gym_api.planning_assignment_revisions(assignment_id,revision,program_version_id,author_id)
    values(assignment.id,assignment.revision,program_version,auth.uid());
  return assignment.id;
end
$$;

revoke execute on function gym_private.lock_planning_member(uuid),gym_private.plan_text(jsonb,integer,boolean),
  gym_private.plan_number(jsonb,numeric,numeric,boolean),gym_private.plan_keys(jsonb,text[]),
  gym_private.freeze_planning_session(uuid,jsonb,jsonb),
  gym_private.planning_member(uuid),gym_private.planning_relation(uuid,uuid),
  gym_private.planning_library(uuid),gym_private.planning_current(uuid) from public,anon,service_role;
revoke execute on function gym_api.save_planning_exercise(uuid,uuid,integer,text,text,text,text,text,text[],text,boolean,boolean),
  gym_api.save_planning_template(uuid,uuid,integer,text,jsonb,boolean,uuid),
  gym_api.publish_planning_program(uuid,uuid,integer,text,integer,jsonb,uuid),
  gym_api.assign_planning_program(uuid,uuid,uuid,integer,boolean) from public,anon,service_role;
grant execute on function gym_api.save_planning_exercise(uuid,uuid,integer,text,text,text,text,text,text[],text,boolean,boolean),
  gym_api.save_planning_template(uuid,uuid,integer,text,jsonb,boolean,uuid),
  gym_api.publish_planning_program(uuid,uuid,integer,text,integer,jsonb,uuid),
  gym_api.assign_planning_program(uuid,uuid,uuid,integer,boolean) to authenticated;

commit;
