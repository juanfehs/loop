import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Server } from './server';

/**
 * Through the network, as the app will do it: real sign-in, real tokens, the public API.
 * Only runs with a local Supabase (GitHub Actions), never against the real project.
 */

const {
  SUPABASE_URL: url = '',
  SUPABASE_PUBLIC_KEY: publicKey = '',
  SUPABASE_SECRET_KEY: secretKey = '',
} = process.env;
const local = /^http:\/\/(127\.0\.0\.1|localhost)[:/]/.test(url);

describe.runIf(local)('through the API', () => {
  let server: Server;
  beforeAll(async () => {
    server = await Server.start();
  }, 60_000);
  afterAll(() => server?.close());

  async function http(path: string, body?: unknown, key = publicKey, token?: string) {
    const res = await fetch(`${url}${path}`, {
      method: body === undefined ? 'GET' : 'POST',
      headers: {
        apikey: key,
        'Content-Type': 'application/json',
        ...(token && { Authorization: `Bearer ${token}` }),
      },
      ...(body !== undefined && { body: JSON.stringify(body) }),
    });
    const text = await res.text();
    return { status: res.status, body: text ? JSON.parse(text) : null };
  }
  const password = randomUUID();
  const adminCreate = (email: string) =>
    http(
      '/auth/v1/admin/users',
      { email, password, email_confirm: true },
      secretKey,
      secretKey.startsWith('ey') ? secretKey : undefined,
    );

  async function person() {
    const email = `${randomUUID().slice(0, 8)}@example.com`;
    await server.invite(email);
    const created = await adminCreate(email);
    expect(created.status, JSON.stringify(created.body)).toBeLessThan(300);
    const signedIn = await http('/auth/v1/token?grant_type=password', { email, password });
    expect(signedIn.status, JSON.stringify(signedIn.body)).toBe(200);
    const token = signedIn.body.access_token as string;
    return {
      email,
      token,
      rpc: (name: string, args = {}) => http(`/rest/v1/rpc/${name}`, args, publicKey, token),
    };
  }

  it('signing up with an email is refused by the hook, even when invited', async () => {
    const email = `${randomUUID().slice(0, 8)}@example.com`;
    await server.invite(email);
    const r = await http('/auth/v1/signup', { email, password });
    expect(r.status).toBe(403);
    expect(JSON.stringify(r.body)).toContain('google_only');
    expect(await server.sql('select 1 from auth.users where email = $1', [email])).toEqual([]);
  });

  it('nobody gets in without an invitation, not even through the administration API', async () => {
    const email = `${randomUUID().slice(0, 8)}@example.com`;
    expect((await adminCreate(email)).status).toBeGreaterThanOrEqual(400);
    expect(await server.sql('select 1 from auth.users where email = $1', [email])).toEqual([]);
  });

  it('a whole life: authorize, save, read, remove a device, export and delete', async () => {
    const me = await person();
    const device = randomUUID();
    const push = (changes: unknown[]) =>
      me.rpc('sync_push', { p_device: device, p_batch: randomUUID(), p_changes: changes });
    expect((await me.rpc('register_device', { p_device: device, p_label: 'iPhone' })).status).toBeLessThan(
      300,
    );
    const early = await push([]);
    expect([early.status, early.body.message]).toEqual([403, 'no_consent']);
    for (const p_purpose of ['account', 'health'])
      await me.rpc('set_consent', { p_purpose, p_granted: true, p_policy_version: '1' });
    const saved = await push([{ kind: 'sets', uid: 'x', op: 'put', at: 1, full: true, set: { kg: 40 } }]);
    expect([saved.status, saved.body.issues]).toEqual([200, []]);

    const pulled = await me.rpc('sync_pull', { p_device: device });
    expect(pulled.body.changes).toMatchObject([{ kind: 'sets', uid: 'x', data: { kg: 40 } }]);
    const read = await http('/rest/v1/records?select=uid', undefined, publicKey, me.token);
    expect(read.body).toEqual([{ uid: 'x' }]);

    // The token carries the session, so removing the device closes it.
    const sessions = () =>
      server.sql(
        'select s.id from auth.sessions s join auth.users u on u.id = s.user_id where u.email = $1',
        [me.email],
      );
    expect(await sessions()).toHaveLength(1);
    await me.rpc('remove_device', { p_device: device });
    expect(await sessions()).toHaveLength(0);
    const removed = await me.rpc('sync_pull', { p_device: device });
    expect([removed.status, removed.body.message]).toEqual([403, 'device_removed']);

    expect((await me.rpc('export_my_data')).body).toMatchObject({
      account: { email: me.email },
      records: [{ uid: 'x' }],
    });
    expect((await me.rpc('delete_my_account')).status).toBeLessThan(300);
    const after = await me.rpc('sync_digest');
    expect([after.status, after.body.message]).toEqual([403, 'no_account']);
    expect((await http('/auth/v1/token?grant_type=password', { email: me.email, password })).status).toBe(
      400,
    );
  });

  it('without a token nothing opens, and another person sees nothing', async () => {
    const ana = await person();
    const beto = await person();
    const device = randomUUID();
    await ana.rpc('register_device', { p_device: device, p_label: 'iPhone' });
    await ana.rpc('set_consent', { p_purpose: 'account', p_granted: true, p_policy_version: '1' });
    await ana.rpc('sync_push', {
      p_device: device,
      p_batch: randomUUID(),
      p_changes: [{ kind: 'sets', uid: 'x', op: 'put', at: 1, full: true, set: { kg: 40 } }],
    });
    for (const table of ['records', 'profiles', 'devices', 'consents', 'invites']) {
      expect((await http(`/rest/v1/${table}`)).status, `anon ${table}`).toBeGreaterThanOrEqual(400);
      const other = await http(`/rest/v1/${table}`, undefined, publicKey, beto.token);
      expect(JSON.stringify(other.body), table).not.toContain(device);
      expect(JSON.stringify(other.body), table).not.toContain(ana.email);
    }
    expect((await http('/rest/v1/rpc/sync_digest', {})).status).toBeGreaterThanOrEqual(400);
    expect(
      (await http('/rest/v1/rpc/hook_before_user_created', { event: {} }, publicKey, ana.token)).status,
    ).toBeGreaterThanOrEqual(400);
    expect((await beto.rpc('sync_pull', { p_device: device })).body.message).toBe('unknown_device');
  });

  it('two devices sending at the same time do not lose or repeat a change number', async () => {
    const me = await person();
    await me.rpc('set_consent', { p_purpose: 'account', p_granted: true, p_policy_version: '1' });
    const devices = [randomUUID(), randomUUID(), randomUUID()];
    for (const p_device of devices) await me.rpc('register_device', { p_device, p_label: 'x' });
    const answers = await Promise.all(
      Array.from({ length: 24 }, (_, i) =>
        me.rpc('sync_push', {
          p_device: devices[i % 3],
          p_batch: randomUUID(),
          p_changes: [{ kind: 'sets', uid: `u${i}`, op: 'put', at: 1, full: true, set: { i } }],
        }),
      ),
    );
    expect(answers.map((r) => r.status)).toEqual(Array(24).fill(200));
    const { changes } = (await me.rpc('sync_pull', { p_device: devices[0] })).body;
    expect(changes.map((c: { seq: number }) => c.seq)).toEqual(Array.from({ length: 24 }, (_, i) => i + 1));
  });
});
