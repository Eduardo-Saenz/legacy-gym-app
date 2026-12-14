begin;
alter table gym_private.client_authorizations drop constraint client_authorizations_scope_check;
alter table gym_private.client_authorizations add constraint client_authorizations_scope_check
check (scope in ('client_record_read','client_profile_write','measurement_read','measurement_write',
'measurement_correct','planning_read','planning_assign'));
create or replace function gym_api.set_client_consent(target uuid, relationship uuid, scope_value text, allow boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if scope_value is null or allow is null or scope_value not in ('client_record_read', 'client_profile_write',
    'measurement_read', 'measurement_write', 'measurement_correct', 'planning_read', 'planning_assign') then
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


alter policy planning_assignment_read on gym_api.planning_assignments
using (gym_private.owns_client(client_id) or
(gym_private.planning_relation(relationship_id,client_id) and gym_private.has_client_scope(client_id,'planning_read')));
create or replace function gym_api.assign_planning_program(target_client uuid, program_version uuid,
  observed_assignment uuid, observed_revision integer, replace_existing boolean)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  relationship uuid;
  member uuid;
  target_member uuid;
  personal_client uuid;
  assignment gym_api.planning_assignments%rowtype;
begin
  perform gym_private.lock_client_write(target_client, 'planning_assign');
  if not gym_private.has_client_scope(target_client, 'planning_read') then
    raise exception 'Acceso denegado' using errcode = '42501';
  end if;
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


commit;
