begin;
alter table gym_api.clients add unique(id,profile_id);
create table gym_private.adult_declarations (
 client_id uuid not null,
 policy_version text not null check(policy_version='adults-mx-v1'),
 declared_by uuid not null,
 declared_at timestamptz not null default clock_timestamp(),
 method text not null check(method in ('activation','account')),
 source_invitation_id uuid references gym_private.client_invitations,
 primary key(client_id,policy_version),
 foreign key(client_id,declared_by) references gym_api.clients(id,profile_id),
 check((method='activation')=(source_invitation_id is not null))
);
create index adult_declarations_invitation on gym_private.adult_declarations(source_invitation_id);
alter table gym_private.adult_declarations enable row level security;
revoke all on gym_private.adult_declarations from public,anon,authenticated,service_role;

create function gym_api.declare_adult(accepted boolean)
returns void language plpgsql security definer set search_path='' as $$
declare target uuid;
begin
 if accepted is distinct from true then
  raise exception 'Confirma que eres una persona adulta' using errcode='22023'; end if;
 select c.id into target from gym_api.clients c where c.profile_id=auth.uid() for update;
 if not found then raise exception 'Acceso denegado' using errcode='42501'; end if;
 insert into gym_private.adult_declarations(client_id,policy_version,declared_by,method)
 values(target,'adults-mx-v1',auth.uid(),'account') on conflict(client_id,policy_version) do nothing;
end $$;

create function gym_api.own_adult_declaration()
returns table(policy_version text,declared_at timestamptz,method text)
language sql stable security definer set search_path='' as $$
 select d.policy_version,d.declared_at,d.method from gym_private.adult_declarations d
 join gym_api.clients c on c.id=d.client_id
 where c.profile_id=auth.uid() and d.policy_version='adults-mx-v1'
$$;
revoke all on function gym_api.declare_adult(boolean),gym_api.own_adult_declaration() from public,anon,authenticated,service_role;
grant execute on function gym_api.declare_adult(boolean),gym_api.own_adult_declaration() to authenticated;

-- Auth verifies the email before the deferred trigger commits. User-editable
-- metadata is never used for admission; the server supplies app_metadata.
create or replace function gym_private.activate_invited_user()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  proof jsonb;
  verified_email text;
  confirmed_at timestamptz;
  invitation uuid;
  membership_id uuid;
  target_client uuid;
  activated_at timestamptz;
begin
  select u.raw_app_meta_data -> '_gym_invitation', u.email, u.email_confirmed_at
    into proof, verified_email, confirmed_at from auth.users as u where u.id = new.id;
  if proof is null then return new; end if;
  if proof->>'adult_policy' is distinct from 'adults-mx-v1' then
    raise exception 'Se requiere declaración de mayoría de edad' using errcode='22023';
  end if;
  invitation := (proof ->> 'id')::uuid;
  select i.coach_membership_id into membership_id from gym_private.client_invitations as i where i.id = invitation;
  perform 1 from gym_api.coach_memberships as m where m.id = membership_id and m.ended_at is null for share;
  if not found then raise exception 'Invitación no disponible' using errcode = '42501'; end if;
  perform 1 from gym_private.client_invitations as i
    where i.id = invitation and i.coach_membership_id = membership_id and i.state = 'pending'
      and i.email = lower(verified_email) and i.token_hash = proof ->> 'hash'
      and i.expires_at > clock_timestamp()
    for update;
  if not found or confirmed_at is null then
    raise exception 'Invitación no disponible' using errcode = '42501';
  end if;

  activated_at := clock_timestamp();
  -- Recheck time after waiting on the invitation lock.
  if not exists (select 1 from gym_private.client_invitations where id = invitation and expires_at > activated_at) then
    raise exception 'Invitación no disponible' using errcode = '42501';
  end if;
  insert into gym_api.profiles (id) values (new.id);
  insert into gym_api.clients (profile_id) values (new.id) returning id into target_client;
  insert into gym_private.adult_declarations(client_id,policy_version,declared_by,declared_at,method,source_invitation_id)
    values(target_client,'adults-mx-v1',new.id,activated_at,'activation',invitation);
  insert into gym_private.coach_client_relationships (client_id, coach_membership_id, started_at)
    values (target_client, membership_id, activated_at);
  update gym_private.client_invitations set state = 'consumed', consumed_by = new.id, changed_at = activated_at
    where id = invitation;
  update auth.users set raw_app_meta_data = raw_app_meta_data - '_gym_invitation' where id = new.id;
  return new;
end
$$;


commit;
