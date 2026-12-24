import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Server, type User } from './server';

let server: Server;
let ana: User;
let beto: User;
let anaDevice: string;
beforeAll(async () => {
  server = await Server.start();
  ({ user: ana, device: anaDevice } = await server.ready('ana'));
  ({ user: beto } = await server.ready('beto'));
  await server.push(ana, anaDevice, [
    { kind: 'sessions', uid: 's1', op: 'put', at: 1, full: true, set: { week: 1, day: 'A' } },
    { kind: 'dailyLogs', uid: '2027-01-18', op: 'put', at: 1, full: true, set: { weightKg: 70 } },
  ]);
}, 60_000);
afterAll(() => server?.close());

const READABLE = ['consents', 'devices', 'profiles', 'records'];
const FUNCTIONS = [
  'delete_my_account',
  'export_my_data',
  'register_device',
  'remove_device',
  'set_consent',
  'sync_digest',
  'sync_pull',
  'sync_push',
];

describe('what each role can reach', () => {
  it('every table has row-level security', async () => {
    const open = await server.sql(
      `select relname from pg_class where relkind in ('r', 'p') and not relrowsecurity
       and relnamespace in ('public'::regnamespace, 'private'::regnamespace)`,
    );
    expect(open).toEqual([]);
  });

  it('signed-in people can only read four tables; the rest of the roles, none', async () => {
    const grants = await server.sql<{ role: string; name: string; privilege: string }>(
      `select r.role, c.relname as name, p.privilege
       from pg_class c
       cross join unnest(array['anon', 'authenticated', 'service_role']) r(role)
       cross join unnest(array['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE', 'REFERENCES', 'TRIGGER']) p(privilege)
       where c.relkind in ('r', 'p', 'v', 'm') and c.relnamespace in ('public'::regnamespace, 'private'::regnamespace)
         and has_table_privilege(r.role, c.oid, p.privilege)
       order by 1, 2, 3`,
    );
    expect(grants).toEqual(READABLE.map((name) => ({ role: 'authenticated', name, privilege: 'SELECT' })));
  });

  it('only signed-in people can call the eight functions, and nobody the internal ones', async () => {
    const grants = await server.sql<{ role: string; name: string }>(
      `select r.role, p.proname as name
       from pg_proc p cross join unnest(array['anon', 'authenticated', 'service_role', 'supabase_auth_admin']) r(role)
       where p.pronamespace in ('public'::regnamespace, 'private'::regnamespace)
         and has_function_privilege(r.role, p.oid, 'EXECUTE')
       order by 1, 2`,
    );
    expect(grants).toEqual([
      ...FUNCTIONS.map((name) => ({ role: 'authenticated', name })),
      { role: 'supabase_auth_admin', name: 'hook_before_user_created' },
    ]);
  });

  it('every function that runs as its owner fixes its search path', async () => {
    const loose = await server.sql(
      `select proname from pg_proc where prosecdef
       and pronamespace in ('public'::regnamespace, 'private'::regnamespace)
       and not coalesce(proconfig, '{}') @> array['search_path=""']`,
    );
    expect(loose).toEqual([]);
  });
});

describe('one person and the data of another', () => {
  it.each(READABLE)('%s: each one sees only their own rows', async (table) => {
    const read = (u: User) =>
      server.as(u, (run) => run<{ user_id: string }>(`select user_id from public.${table}`));
    const mine = await read(ana);
    expect(mine.length).toBeGreaterThan(0);
    expect(new Set(mine.map((r) => r.user_id))).toEqual(new Set([ana.id]));
    expect((await read(beto)).filter((r) => r.user_id === ana.id)).toEqual([]);
  });

  it.each([...READABLE, 'invites'])('%s: nobody can write to it directly', async (table) => {
    for (const statement of [
      `insert into public.${table} default values`,
      `update public.${table} set ${table === 'invites' ? 'used_at = null' : 'user_id = user_id'}`,
      `delete from public.${table}`,
      `truncate public.${table}`,
    ])
      for (const who of [ana, null])
        await expect(server.as(who, (run) => run(statement))).rejects.toThrow(/permission denied/);
  });

  it('the invitation list cannot be read', async () => {
    for (const who of [ana, null])
      await expect(server.as(who, (run) => run('select * from public.invites'))).rejects.toThrow(
        /permission denied/,
      );
  });

  it('without signing in, nothing can be read or called', async () => {
    for (const table of READABLE)
      await expect(server.as(null, (run) => run(`select * from public.${table}`))).rejects.toThrow(
        /permission denied/,
      );
    for (const [name, args] of [
      ['sync_digest', {}],
      ['export_my_data', {}],
      ['delete_my_account', {}],
      ['set_consent', { p_purpose: 'health', p_granted: true, p_policy_version: 'x' }],
      ['register_device', { p_device: anaDevice, p_label: 'x' }],
      ['remove_device', { p_device: anaDevice }],
      ['sync_pull', { p_device: anaDevice }],
      ['sync_push', { p_device: anaDevice, p_batch: anaDevice, p_changes: [] }],
    ] as const)
      await expect(server.call(null, name, args)).rejects.toThrow(/permission denied/);
  });

  it("another person's device id is useless", async () => {
    await expect(server.pull(beto, anaDevice)).rejects.toThrow('unknown_device');
    await expect(server.push(beto, anaDevice, [])).rejects.toThrow('unknown_device');
    await expect(server.call(beto, 'remove_device', { p_device: anaDevice })).rejects.toThrow(
      'unknown_device',
    );
  });

  it('the same item id in two accounts is two items', async () => {
    const device = await server.device(beto);
    await server.push(beto, device, [
      { kind: 'sessions', uid: 's1', op: 'put', at: 9, full: true, set: { week: 7 } },
    ]);
    await server.push(beto, device, [{ kind: 'dailyLogs', uid: '2027-01-18', op: 'del', at: 9 }]);
    const mine = (await server.pull(ana, anaDevice)).changes;
    expect(mine.map((c) => [c.uid, c.data])).toEqual([
      ['s1', { week: 1, day: 'A' }],
      ['2027-01-18', { weightKg: 70 }],
    ]);
    const exported = await server.call<{ records: unknown[]; account: { email: string } }>(
      beto,
      'export_my_data',
    );
    expect(exported.account.email).toBe(beto.email);
    expect(JSON.stringify(exported)).not.toContain(ana.id);
    expect(JSON.stringify(exported)).not.toContain('weightKg');
  });
});
