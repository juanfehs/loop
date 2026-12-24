-- Loop server, 1 of 3: tables and permissions.
--
-- A person reads only their own rows (row-level security) and never writes to a table directly: every
-- write goes through the functions of the next two files. All event times are device times in ms.

-- Nothing is public by default. Each function and table below grants what it needs. Not even the server's
-- secret key (service_role) can read a row: Loop does not use it.
alter default privileges revoke execute on functions from public;
alter default privileges in schema public revoke all on tables from anon, authenticated, service_role;
alter default privileges in schema public revoke all on sequences from anon, authenticated, service_role;
alter default privileges in schema public revoke all on functions from anon, authenticated, service_role;

-- Helpers and internal state. Not exposed by the API, and no app role can use it.
create schema private;
revoke all on schema private from public;

-- What can be stored. `kind` is the name of the table on the device; `X.health` holds the health fields of
-- the row of X with the same uid, so that they can be authorized, and deleted, on their own.
-- `blocked` are the fields that must not come in that kind: health data, or data that never leaves the device.
create table private.kinds (
  kind    text primary key,
  health  boolean not null,
  blocked text[] not null default '{}'
);
insert into private.kinds (kind, health, blocked) values
  ('settings', false, '{heightCm,targetWeightKg,creatineG,backup,lastBackupAt,lastExportAt,demoLoaded}'),
  ('settings.health', true, '{backup,lastBackupAt,lastExportAt,demoLoaded}'),
  ('cycles', false, '{}'),
  ('files', false, '{json.athlete,json.bodyweightCheckpoints,json.reported.bodyMetrics}'),
  ('files.health', true, '{}'),
  ('sessions', false, '{notes,readiness}'),
  ('sessions.health', true, '{}'),
  ('sets', false, '{bodyweightKg}'),
  ('sets.health', true, '{}'),
  ('calendarAdjustments', false, '{note}'),
  ('calendarAdjustments.health', true, '{}'),
  ('loadAdjustments', false, '{}'),
  ('suggestions', false, '{detail}'),
  ('suggestions.health', true, '{}'),
  ('kickboxing', false, '{notes}'),
  ('kickboxing.health', true, '{}'),
  ('dailyLogs', true, '{waterEvents}'),
  ('water', true, '{}'),
  ('checkins', true, '{}'),
  ('foods', true, '{}'),
  ('foodEntries', true, '{}');

-- Who may create an account while Loop is a trial. The owner adds rows from the dashboard.
create table public.invites (
  email      text primary key check (email like '%_@_%'),
  invited_at timestamptz not null default now(),
  used_at    timestamptz
);

create function private.normalize_invite() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.email := lower(btrim(new.email));
  return new;
end $$;
create trigger normalize_invite before insert or update on public.invites
  for each row execute function private.normalize_invite();

create table public.profiles (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  sync_seq   bigint not null default 0,
  bytes_used bigint not null default 0
);
comment on column public.profiles.sync_seq is 'Last change number. Every push locks this row, so numbers are seen in order.';

create table public.devices (
  user_id      uuid not null references public.profiles (user_id) on delete cascade,
  device_id    uuid not null,
  label        text not null check (length(label) between 1 and 60),
  created_at   timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  removed_at   timestamptz,
  auth_session uuid,
  last_batch   uuid,
  last_result  jsonb,
  primary key (user_id, device_id)
);
comment on column public.devices.last_batch is 'Last batch applied: sending it again returns the same answer and changes nothing.';

create table public.records (
  user_id    uuid not null references public.profiles (user_id) on delete cascade,
  kind       text not null references private.kinds (kind),
  uid        text not null check (length(uid) between 1 and 200),
  data       jsonb not null check (jsonb_typeof(data) = 'object'),
  field_ts   jsonb not null check (jsonb_typeof(field_ts) = 'object'),
  updated_at bigint not null,
  deleted_at bigint,
  seq        bigint not null,
  primary key (user_id, kind, uid)
);
create unique index records_by_seq on public.records (user_id, seq);
create index records_kind on public.records (kind);
comment on column public.records.field_ts is 'When each field was last edited, so edits to different fields of the same item both stay.';
comment on column public.records.deleted_at is 'Deleted items keep only this mark: their data is erased.';

-- Proof of each authorization and withdrawal. Only adds rows.
create table public.consents (
  id             bigint generated always as identity primary key,
  user_id        uuid not null references public.profiles (user_id) on delete cascade,
  purpose        text not null check (purpose in ('account', 'health')),
  policy_version text not null check (length(policy_version) between 1 and 40),
  granted        boolean not null,
  at             timestamptz not null default now()
);
create index consents_latest on public.consents (user_id, purpose, id desc);

-- One row. The daily backup writes here: it proves there is a recent copy and keeps the project active.
create table private.backup_status (
  only_row boolean primary key default true check (only_row),
  last_at  timestamptz not null,
  counts   jsonb not null
);

alter table private.kinds enable row level security;
alter table private.backup_status enable row level security;
alter table public.invites enable row level security;
alter table public.profiles enable row level security;
alter table public.devices enable row level security;
alter table public.records enable row level security;
alter table public.consents enable row level security;

create policy own_rows on public.profiles for select to authenticated using (user_id = (select auth.uid()));
create policy own_rows on public.devices for select to authenticated using (user_id = (select auth.uid()));
create policy own_rows on public.records for select to authenticated using (user_id = (select auth.uid()));
create policy own_rows on public.consents for select to authenticated using (user_id = (select auth.uid()));

revoke all on public.invites, public.profiles, public.devices, public.records, public.consents
  from public, anon, authenticated, service_role;
grant select on public.profiles, public.devices, public.records, public.consents to authenticated;
