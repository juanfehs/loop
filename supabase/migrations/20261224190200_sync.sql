-- Loop server, 3 of 3: synchronization.
--
-- A change is one of:
--   {"kind", "uid", "op": "put", "at": ms, "set": {field: value}, "unset": [field], "full": true|false}
--   {"kind", "uid", "op": "del", "at": ms}
-- `full` says that `set` carries every field of the item. It is required to create one, or to bring back a
-- deleted one; otherwise the answer is `need_full` and the device sends it again whole.

create function private.record_bytes(p_data jsonb, p_field_ts jsonb) returns bigint
language sql immutable set search_path = '' as $$
  -- 200 is about what the row and its two indexes take, so that empty rows are not free.
  select 200 + octet_length(p_data::text) + octet_length(p_field_ts::text)
$$;

create function private.bytes_of(p_user uuid) returns bigint
language sql stable security definer set search_path = '' as $$
  select coalesce(sum(private.record_bytes(data, field_ts)), 0)::bigint from public.records where user_id = p_user
$$;

create function private.last_edit(p_field_ts jsonb) returns bigint
language sql immutable set search_path = '' as $$
  select coalesce(max(value::bigint), 0) from jsonb_each_text(p_field_ts)
$$;

-- Applies a batch in one transaction: all of it or nothing. The answer lists only what was not applied as
-- sent. Sending the same batch again returns the same answer without touching anything.
create function public.sync_push(
  p_device uuid, p_batch uuid, p_changes jsonb, p_many_deletes boolean default false
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_user    uuid := private.me();
  v_device  public.devices := private.my_device(v_user, p_device);
  v_now     bigint := floor(extract(epoch from clock_timestamp()) * 1000);
  v_health  boolean := private.consent(v_user, 'health');
  v_seq     bigint;
  v_bytes   bigint;
  v_grown   bigint := 0;
  v_issues  jsonb := '[]'::jsonb;
  v_result  jsonb;
  v_kind    private.kinds;
  v_old     public.records;
  v_exists  boolean;
  v_status  text;
  v_at      bigint;
  v_data    jsonb;
  v_ts      jsonb;
  v_deleted bigint;
  v_key     text;
  c         jsonb;
begin
  if p_batch is null or p_changes is null or jsonb_typeof(p_changes) <> 'array' then
    perform private.fail('invalid', 400);
  end if;
  if v_device.last_batch = p_batch then return v_device.last_result; end if;
  if jsonb_array_length(p_changes) > 500 then perform private.fail('batch_too_big', 413); end if;
  if not private.consent(v_user, 'account') then perform private.fail('no_consent', 403); end if;
  -- A safety net: the app asks the person before deleting this many things.
  if not coalesce(p_many_deletes, false)
     and (select count(*) from jsonb_array_elements(p_changes) x where x ->> 'op' = 'del') > 50 then
    perform private.fail('many_deletes', 409);
  end if;
  select sync_seq, bytes_used into v_seq, v_bytes from public.profiles where user_id = v_user;

  for c in select value from jsonb_array_elements(p_changes) with ordinality order by ordinality loop
    v_status := null;
    v_kind := null;
    if jsonb_typeof(c) = 'object' then
      select * into v_kind from private.kinds where kind = c ->> 'kind';
    end if;
    if v_kind.kind is null
       or jsonb_typeof(c -> 'uid') is distinct from 'string' or length(c ->> 'uid') not between 1 and 200
       or jsonb_typeof(c -> 'at') is distinct from 'number'
       or (c ->> 'at')::numeric not between 0 and 9007199254740991
       or coalesce(c ->> 'op', '') not in ('put', 'del')
       or (c ->> 'op' = 'put' and (
         jsonb_typeof(c -> 'set') is distinct from 'object'
         or not case when jsonb_typeof(coalesce(c -> 'unset', '[]')) = 'array' then not exists (
              select 1 from jsonb_array_elements(coalesce(c -> 'unset', '[]')) u where jsonb_typeof(u) <> 'string')
            else false end
         or jsonb_typeof(coalesce(c -> 'full', 'false')) <> 'boolean')) then
      v_status := 'invalid';
    elsif v_kind.health and not v_health then
      v_status := 'no_consent';
    elsif c ->> 'op' = 'put' and exists (
      select 1 from unnest(v_kind.blocked) b
      where c -> 'set' #> string_to_array(b, '.') is not null
    ) then
      v_status := 'blocked_field';
    end if;

    if v_status is null then
      -- A clock set in the future would win every conflict until that day.
      v_at := least(floor((c ->> 'at')::numeric)::bigint, v_now);
      select * into v_old from public.records
        where user_id = v_user and kind = v_kind.kind and uid = c ->> 'uid';
      v_exists := found;
      v_data := null;

      if c ->> 'op' = 'del' then
        if v_exists and v_old.deleted_at is null and v_at < private.last_edit(v_old.field_ts) then
          v_status := 'stale';
        elsif not v_exists or v_old.deleted_at is null or v_at > v_old.deleted_at then
          v_data := '{}'::jsonb;
          v_ts := '{}'::jsonb;
          v_deleted := v_at;
        end if;

      elsif not v_exists or v_old.deleted_at is not null then
        if v_exists and v_at <= v_old.deleted_at then
          v_status := 'stale';
        elsif not coalesce((c ->> 'full')::boolean, false) then
          v_status := 'need_full';
        else
          v_data := c -> 'set';
          select coalesce(jsonb_object_agg(k, v_at), '{}') into v_ts from (
            select jsonb_object_keys(c -> 'set') k
            union select jsonb_array_elements_text(coalesce(c -> 'unset', '[]'))
          ) f;
          v_deleted := null;
        end if;

      else
        -- Field by field, the latest edit wins. On a tie, the last one to arrive.
        v_data := v_old.data;
        v_ts := v_old.field_ts;
        v_deleted := null;
        for v_key in
          select jsonb_object_keys(c -> 'set')
          union select jsonb_array_elements_text(coalesce(c -> 'unset', '[]'))
        loop
          if v_at < coalesce((v_ts ->> v_key)::bigint, 0) then
            if v_data -> v_key is distinct from c -> 'set' -> v_key then v_status := 'stale'; end if;
          else
            v_data := case when c -> 'set' ? v_key
              then jsonb_set(v_data, array[v_key], c -> 'set' -> v_key)
              else v_data - v_key end;
            v_ts := jsonb_set(v_ts, array[v_key], to_jsonb(v_at));
          end if;
        end loop;
      end if;

      if v_data is not null and octet_length(v_data::text) > 2 * 1024 * 1024 then
        v_status := 'too_big';
        v_data := null;
      end if;

      if v_data is not null and not (
        v_exists and v_old.data = v_data and v_old.field_ts = v_ts and v_old.deleted_at is not distinct from v_deleted
      ) then
        v_seq := v_seq + 1;
        v_grown := v_grown + private.record_bytes(v_data, v_ts)
          - case when v_exists then private.record_bytes(v_old.data, v_old.field_ts) else 0 end;
        insert into public.records (user_id, kind, uid, data, field_ts, updated_at, deleted_at, seq)
          values (v_user, v_kind.kind, c ->> 'uid', v_data, v_ts,
                  coalesce(v_deleted, private.last_edit(v_ts)), v_deleted, v_seq)
        on conflict (user_id, kind, uid) do update
          set data = excluded.data, field_ts = excluded.field_ts, updated_at = excluded.updated_at,
              deleted_at = excluded.deleted_at, seq = excluded.seq;
      end if;
    end if;

    if v_status is not null then
      v_issues := v_issues || jsonb_build_array(
        jsonb_build_object('kind', c -> 'kind', 'uid', c -> 'uid', 'status', v_status)
        -- What the server has instead: the device may have passed this change number already.
        || case when v_status = 'stale' then (
             select jsonb_build_object('current', private.as_change(r)) from public.records r
             where r.user_id = v_user and r.kind = v_kind.kind and r.uid = c ->> 'uid')
           else '{}' end);
    end if;
  end loop;

  if v_grown > 0 and v_bytes + v_grown > 20 * 1024 * 1024 then perform private.fail('quota', 413); end if;
  update public.profiles set sync_seq = v_seq, bytes_used = v_bytes + v_grown where user_id = v_user;
  v_result := jsonb_build_object('seq', v_seq, 'now', v_now, 'issues', v_issues);
  update public.devices set last_batch = p_batch, last_result = v_result
    where user_id = v_user and device_id = p_device;
  return v_result;
end $$;

create function private.as_change(r public.records) returns jsonb
language sql immutable set search_path = '' as $$
  select jsonb_build_object('kind', r.kind, 'uid', r.uid, 'seq', r.seq, 'at', r.updated_at)
    || case when r.deleted_at is null then jsonb_build_object('data', r.data) else '{"deleted": true}' end
$$;

-- Changes after `p_after`, in order. Pages end at `p_limit` items or about 1 MB, whichever comes first.
create function public.sync_pull(p_device uuid, p_after bigint default 0, p_limit int default 500) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_user  uuid := private.me();
  v_seq   bigint;
  v_page  jsonb;
  v_next  bigint;
begin
  perform private.my_device(v_user, p_device);
  select sync_seq into v_seq from public.profiles where user_id = v_user;
  select coalesce(jsonb_agg(private.as_change(p.r) order by (p.r).seq), '[]'), max((p.r).seq) into v_page, v_next
  from (
    select x.r, sum(private.record_bytes((x.r).data, (x.r).field_ts)) over (order by (x.r).seq) as size,
           row_number() over (order by (x.r).seq) as n
    from (
      select r from public.records r where r.user_id = v_user and r.seq > coalesce(p_after, 0)
      order by r.seq limit least(greatest(coalesce(p_limit, 500), 1), 500)
    ) x
  ) p
  where p.n = 1 or p.size <= 1024 * 1024;
  v_next := coalesce(v_next, greatest(coalesce(p_after, 0), v_seq));
  return jsonb_build_object(
    'changes', v_page,
    'next', v_next,
    'more', exists (select 1 from public.records where user_id = v_user and seq > v_next),
    'consents', jsonb_build_object(
      'account', private.consent(v_user, 'account'), 'health', private.consent(v_user, 'health')));
end $$;

-- How much there is of each kind, to compare the device with the account.
create function public.sync_digest() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := private.me();
begin
  return (
    select jsonb_build_object(
      'seq', p.sync_seq, 'bytes', p.bytes_used, 'maxBytes', 20 * 1024 * 1024,
      'counts', (
        select coalesce(jsonb_object_agg(kind, n), '{}') from (
          select kind, count(*) as n from public.records
          where user_id = v_user and deleted_at is null group by kind
        ) k))
    from public.profiles p where p.user_id = v_user);
end $$;

revoke all on function
  public.sync_push(uuid, uuid, jsonb, boolean), public.sync_pull(uuid, bigint, int), public.sync_digest()
  from public, anon, authenticated, service_role;
grant execute on function
  public.sync_push(uuid, uuid, jsonb, boolean), public.sync_pull(uuid, bigint, int), public.sync_digest()
  to authenticated;
revoke all on all functions in schema private from public, anon, authenticated, service_role;
