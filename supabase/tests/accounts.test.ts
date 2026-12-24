import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Server } from './server';

let server: Server;
beforeAll(async () => {
  server = await Server.start();
}, 60_000);
afterAll(() => server?.close());

const hook = async (email: string | null, provider = 'google') =>
  (
    await server.sql<{ out: { error?: { message: string; http_code: number } } }>(
      'select public.hook_before_user_created($1::text::jsonb) as out',
      [JSON.stringify({ user: { email, app_metadata: { provider } } })],
    )
  )[0].out;

describe('invitations', () => {
  it('only invited addresses can create an account, whatever the capitals', async () => {
    await server.invite('  Invitada@Example.com ');
    expect(await hook('invitada@example.com')).toEqual({});
    expect(await hook('INVITADA@example.com')).toEqual({});
    expect(await hook('extra@example.com')).toEqual({ error: { http_code: 403, message: 'not_invited' } });
    expect(await hook(null)).toEqual({ error: { http_code: 403, message: 'not_invited' } });
  });

  it('and only with Google', async () => {
    await server.invite('correo@example.com');
    expect((await hook('correo@example.com', 'email')).error?.message).toBe('google_only');
  });

  it('if the hook is off, the database still keeps strangers out', async () => {
    const id = randomUUID();
    await expect(
      server.sql('insert into auth.users (id, email) values ($1, $2)', [id, `${id}@example.com`]),
    ).rejects.toThrow('not_invited');
    expect(await server.sql('select 1 from auth.users where id = $1', [id])).toEqual([]);
  });

  it('a new account gets its profile and uses its invitation', async () => {
    const ana = await server.person('ana');
    expect(
      await server.sql('select sync_seq::int as seq from public.profiles where user_id = $1', [ana.id]),
    ).toEqual([{ seq: 0 }]);
    const [invite] = await server.sql('select used_at from public.invites where email = $1', [ana.email]);
    expect(invite.used_at).not.toBeNull();
  });
});

describe('authorizations', () => {
  it('without one, nothing is stored', async () => {
    const ana = await server.person();
    const device = await server.device(ana);
    await expect(server.push(ana, device, [])).rejects.toThrow('no_consent');
    await server.consent(ana, 'health');
    await expect(server.push(ana, device, [])).rejects.toThrow('no_consent');
  });

  it('health data needs its own; the rest is saved without it', async () => {
    const ana = await server.person();
    await server.consent(ana, 'account');
    const device = await server.device(ana);
    const { issues } = await server.push(ana, device, [
      { kind: 'sessions', uid: 's1', op: 'put', at: 1, full: true, set: { week: 1 } },
      { kind: 'sessions.health', uid: 's1', op: 'put', at: 1, full: true, set: { notes: 'inventado' } },
      { kind: 'dailyLogs', uid: '2027-01-18', op: 'put', at: 1, full: true, set: { weightKg: 70 } },
    ]);
    expect(issues.map((i) => [i.kind, i.status])).toEqual([
      ['sessions.health', 'no_consent'],
      ['dailyLogs', 'no_consent'],
    ]);
    const pulled = await server.pull(ana, device);
    expect(pulled.changes.map((c) => c.kind)).toEqual(['sessions']);
    expect(pulled.consents).toEqual({ account: true, health: false });
  });

  it('withdrawing health erases it from the server at once, without telling devices to delete it', async () => {
    const { user, device } = await server.ready();
    await server.push(user, device, [
      { kind: 'sessions', uid: 's1', op: 'put', at: 5, full: true, set: { week: 1 } },
      { kind: 'dailyLogs', uid: '2027-01-18', op: 'put', at: 5, full: true, set: { weightKg: 70.5 } },
    ]);
    // A stale edit leaves a copy of the row in the saved answer of the device: it must go too.
    await server.push(user, device, [
      { kind: 'dailyLogs', uid: '2027-01-18', op: 'put', at: 1, set: { weightKg: 60 } },
    ]);
    expect(await server.consent(user, 'health', false)).toEqual({ account: true, health: false });
    const { changes } = await server.pull(user, device);
    expect(changes.map((c) => c.kind)).toEqual(['sessions']);
    expect(changes.some((c) => c.deleted)).toBe(false);
    expect(JSON.stringify(await server.call(user, 'export_my_data'))).not.toContain('70.5');
    const [left] = await server.sql(
      `select (select count(*)::int from public.devices where user_id = $1 and last_result is not null) as answers,
              (select bytes_used from public.profiles where user_id = $1)::int as counted,
              (select private.bytes_of($1))::int as real`,
      [user.id],
    );
    expect(left.answers).toBe(0);
    expect(left.counted).toBe(left.real);
  });

  it('keeps proof of each decision, in order', async () => {
    const ana = await server.person();
    await server.consent(ana, 'account');
    await server.consent(ana, 'health');
    await server.consent(ana, 'health', false);
    const rows = await server.as(ana, (run) =>
      run('select purpose, granted, policy_version from public.consents order by id'),
    );
    expect(rows).toEqual([
      { purpose: 'account', granted: true, policy_version: '2027-01' },
      { purpose: 'health', granted: true, policy_version: '2027-01' },
      { purpose: 'health', granted: false, policy_version: '2027-01' },
    ]);
  });

  it('rejects unknown purposes and empty versions', async () => {
    const ana = await server.person();
    for (const args of [
      { p_purpose: 'ads', p_granted: true, p_policy_version: '1' },
      { p_purpose: null, p_granted: true, p_policy_version: '1' },
      { p_purpose: 'account', p_granted: null, p_policy_version: '1' },
      { p_purpose: 'account', p_granted: true, p_policy_version: '  ' },
    ])
      await expect(server.call(ana, 'set_consent', args)).rejects.toThrow('invalid');
  });
});

describe('devices', () => {
  it('a removed device stops syncing, and its sign-in is closed', async () => {
    const { user: phone, device: phoneId } = await server.ready();
    const tablet = await server.signIn(phone);
    const tabletId = await server.device(tablet, 'iPad');
    await server.call(phone, 'remove_device', { p_device: tabletId });
    await expect(server.pull(tablet, tabletId)).rejects.toThrow('device_removed');
    await expect(server.push(tablet, tabletId, [])).rejects.toThrow('device_removed');
    // Not even with another id while the old sign-in is still valid.
    await expect(server.device(tablet)).rejects.toThrow('device_removed');
    expect(await server.sql('select 1 from auth.sessions where id = $1', [tablet.session])).toEqual([]);
    // The other device is untouched, and signing in again works.
    await server.pull(phone, phoneId);
    await server.device(await server.signIn(phone), 'iPad');
  });

  it('has a limit', async () => {
    const { user } = await server.ready();
    for (let i = 0; i < 19; i++) await server.device(user);
    await expect(server.device(user)).rejects.toThrow('too_many_devices');
  });
});

describe('export and deletion', () => {
  it('exports everything stored about the person', async () => {
    const { user, device } = await server.ready('ana');
    await server.push(user, device, [
      { kind: 'sets', uid: 'x', op: 'put', at: 3, full: true, set: { kg: 40, reps: 8 } },
    ]);
    const out = await server.call<Record<string, never>>(user, 'export_my_data');
    expect(out).toMatchObject({
      format: 'loop.account/1',
      account: { id: user.id, email: user.email, fromGoogle: { full_name: 'ana' } },
      invite: { email: user.email },
      consents: [{ purpose: 'account' }, { purpose: 'health' }],
      devices: [{ device_id: device, label: 'iPhone' }],
      records: [{ kind: 'sets', uid: 'x', data: { kg: 40, reps: 8 }, field_ts: { kg: 3, reps: 3 } }],
    });
  });

  it('deletes the account and every row of the person, and only theirs', async () => {
    const { user: ana, device } = await server.ready();
    const { user: beto, device: other } = await server.ready();
    for (const [u, d] of [
      [ana, device],
      [beto, other],
    ] as const)
      await server.push(u, d, [{ kind: 'sets', uid: 'x', op: 'put', at: 3, full: true, set: { kg: 40 } }]);
    await server.call(ana, 'delete_my_account');
    const left = async (id: string, email: string) =>
      (
        await server.sql(
          `select (select count(*) from auth.users where id = $1)::int as users,
                  (select count(*) from auth.sessions where user_id = $1)::int as sessions,
                  (select count(*) from public.profiles where user_id = $1)::int as profiles,
                  (select count(*) from public.devices where user_id = $1)::int as devices,
                  (select count(*) from public.records where user_id = $1)::int as records,
                  (select count(*) from public.consents where user_id = $1)::int as consents,
                  (select count(*) from public.invites where email = $2)::int as invites`,
          [id, email],
        )
      )[0];
    expect(new Set(Object.values(await left(ana.id, ana.email)))).toEqual(new Set([0]));
    expect(await left(beto.id, beto.email)).toMatchObject({ users: 1, records: 1, consents: 2, invites: 1 });
    // The old sign-in is valid for a while longer, but it opens nothing and creates nothing.
    await expect(server.call(ana, 'sync_digest')).rejects.toThrow('no_account');
    await expect(server.device(ana)).rejects.toThrow('no_account');
  });
});
