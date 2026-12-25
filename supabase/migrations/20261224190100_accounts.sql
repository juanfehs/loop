-- Loop server, 2 of 3: accounts, authorizations, devices, export and deletion.
--
-- Functions run as their owner, so each one starts by finding out who is asking and touches only rows of
-- that person. Errors are short codes that the app translates.

create function private.fail(code text, status int) returns void
language plpgsql set search_path = '' as $$
begin
  raise exception using errcode = 'PT' || status, message = code;
end $$;

-- The person asking. Locks their profile: everything that writes for one person runs one at a time.
create function private.me() returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := auth.uid();
begin
  if v_user is null then perform private.fail('not_signed_in', 401); end if;
  perform 1 from public.profiles where user_id = v_user for update;
  -- The session of a deleted account stays valid for up to an hour.
  if not found then perform private.fail('no_account', 403); end if;
  return v_user;
end $$;

create function private.consent(p_user uuid, p_purpose text) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((
    select granted from public.consents where user_id = p_user and purpose = p_purpose order by id desc limit 1
  ), false)
$$;

---------------------------------------------------------------------------------------------- Invitations

-- Supabase Auth asks here before creating an account.
create function public.hook_before_user_created(event jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if event #>> '{user,app_metadata,provider}' is distinct from 'google' then
    return '{"error": {"http_code": 403, "message": "google_only"}}'::jsonb;
  end if;
  if not exists (select 1 from public.invites where email = lower(btrim(event #>> '{user,email}'))) then
    return '{"error": {"http_code": 403, "message": "not_invited"}}'::jsonb;
  end if;
  return '{}'::jsonb;
end $$;
revoke all on function public.hook_before_user_created(jsonb) from public, anon, authenticated, service_role;
grant execute on function public.hook_before_user_created(jsonb) to supabase_auth_admin;

-- The hook is switched on in the dashboard. If someone forgets, this still keeps strangers out.
create function private.on_user_created() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.invites set used_at = now() where email = lower(btrim(new.email));
  if not found then perform private.fail('not_invited', 403); end if;
  insert into public.profiles (user_id) values (new.id);
  return new;
end $$;
create trigger loop_on_user_created after insert on auth.users
  for each row execute function private.on_user_created();

------------------------------------------------------------------------------------------- Authorizations

create function public.set_consent(p_purpose text, p_granted boolean, p_policy_version text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := private.me();
begin
  if p_purpose is null or p_purpose not in ('account', 'health') or p_granted is null
     or length(coalesce(btrim(p_policy_version), '')) not between 1 and 40 then
    perform private.fail('invalid', 400);
  end if;
  insert into public.consents (user_id, purpose, granted, policy_version)
    values (v_user, p_purpose, p_granted, btrim(p_policy_version));

  if not p_granted then
    -- Erased, without a deletion mark: a mark would delete the data from the person's devices too.
    delete from public.records r using private.kinds k
      where r.user_id = v_user and k.kind = r.kind and (k.health or p_purpose = 'account');
    update public.devices set last_batch = null, last_result = null where user_id = v_user;
    update public.profiles set bytes_used = private.bytes_of(v_user) where user_id = v_user;
  end if;
  return jsonb_build_object(
    'account', private.consent(v_user, 'account'), 'health', private.consent(v_user, 'health'));
end $$;

------------------------------------------------------------------------------------------------- Devices

create function private.session_id() returns uuid
language sql stable set search_path = '' as $$
  select nullif(auth.jwt() ->> 'session_id', '')::uuid
$$;

create function public.register_device(p_device uuid, p_label text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := private.me();
  v_label text := left(coalesce(nullif(btrim(p_label), ''), 'Dispositivo'), 60);
begin
  if p_device is null then perform private.fail('invalid', 400); end if;
  -- A removed device cannot come back with the same sign-in, not even with another id. Signing in again
  -- makes a new session, and the app then uses a new device id.
  if exists (
    select 1 from public.devices where user_id = v_user and removed_at is not null
      and (device_id = p_device or auth_session = private.session_id())
  ) then
    perform private.fail('device_removed', 403);
  end if;
  if (select count(*) from public.devices
      where user_id = v_user and removed_at is null and device_id <> p_device) >= 20 then
    perform private.fail('too_many_devices', 403);
  end if;
  insert into public.devices (user_id, device_id, label, auth_session)
    values (v_user, p_device, v_label, private.session_id())
  on conflict (user_id, device_id) do update
    set label = excluded.label, auth_session = excluded.auth_session, last_seen_at = now();
end $$;

create function public.remove_device(p_device uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := private.me();
  v_session uuid;
begin
  update public.devices set removed_at = coalesce(removed_at, now()), last_batch = null, last_result = null
    where user_id = v_user and device_id = p_device
    returning auth_session into v_session;
  if not found then perform private.fail('unknown_device', 404); end if;
  delete from auth.sessions where id = v_session and user_id = v_user;
end $$;

-- Every sync call goes through here.
create function private.my_device(p_user uuid, p_device uuid) returns public.devices
language plpgsql security definer set search_path = '' as $$
declare
  v_device public.devices;
begin
  update public.devices set last_seen_at = now() where user_id = p_user and device_id = p_device
    returning * into v_device;
  if not found then perform private.fail('unknown_device', 404); end if;
  if v_device.removed_at is not null then perform private.fail('device_removed', 403); end if;
  return v_device;
end $$;

--------------------------------------------------------------------------------------- Export and deletion

create function public.export_my_data() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := private.me();
begin
  return jsonb_build_object(
    'format', 'loop.account/1',
    'exportedAt', now(),
    'account', (
      select jsonb_build_object(
        'id', u.id, 'email', u.email, 'createdAt', u.created_at, 'lastSignInAt', u.last_sign_in_at,
        'fromGoogle', u.raw_user_meta_data, 'bytesUsed', p.bytes_used)
      from auth.users u join public.profiles p on p.user_id = u.id where u.id = v_user),
    'invite', (
      select to_jsonb(i) from public.invites i join auth.users u on lower(btrim(u.email)) = i.email
      where u.id = v_user),
    'consents', (
      select coalesce(jsonb_agg(to_jsonb(c) - 'user_id' order by c.id), '[]')
      from public.consents c where c.user_id = v_user),
    'devices', (
      select coalesce(jsonb_agg(to_jsonb(d) - '{user_id,last_batch,last_result}'::text[] order by d.created_at), '[]')
      from public.devices d where d.user_id = v_user),
    'records', (
      select coalesce(jsonb_agg(to_jsonb(r) - 'user_id' order by r.seq), '[]')
      from public.records r where r.user_id = v_user));
end $$;

-- Everything else goes with the account, in cascade. There is no undo on the server.
create function public.delete_my_account() returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := private.me();
begin
  delete from public.invites i using auth.users u where u.id = v_user and i.email = lower(btrim(u.email));
  delete from auth.users where id = v_user;
end $$;

revoke all on function
  public.set_consent(text, boolean, text), public.register_device(uuid, text), public.remove_device(uuid),
  public.export_my_data(), public.delete_my_account()
  from public, anon, authenticated, service_role;
grant execute on function
  public.set_consent(text, boolean, text), public.register_device(uuid, text), public.remove_device(uuid),
  public.export_my_data(), public.delete_my_account()
  to authenticated;
