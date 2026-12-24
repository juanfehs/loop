import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { DEVICE_FIELDS, KEYED_TABLES, UID_TABLES } from '../../src/data/changes';
import { Server, type Change, type User } from './server';

let server: Server;
let user: User;
let a: string;
let b: string;
beforeAll(async () => {
  server = await Server.start();
  ({ user, device: a } = await server.ready());
  b = await server.device(user, 'iPad');
}, 60_000);
afterAll(() => server?.close());

const put = (uid: string, at: number, set: Record<string, unknown>, over: Partial<Change> = {}): Change => ({
  kind: 'sets',
  uid,
  op: 'put',
  at,
  set,
  ...over,
});
const create = (uid: string, at: number, set: Record<string, unknown>, kind = 'sets') =>
  put(uid, at, set, { full: true, kind });
const del = (uid: string, at: number, kind = 'sets'): Change => ({ kind, uid, op: 'del', at });
const row = async (uid: string) =>
  (
    await server.sql(
      'select data, field_ts, deleted_at::float8 as deleted_at, seq::int as seq from public.records where user_id = $1 and uid = $2',
      [user.id, uid],
    )
  )[0];
const statuses = (r: { issues: { uid: string; status: string }[] }) => r.issues.map((i) => i.status);

describe('combining edits', () => {
  it('edits to different fields of the same item both stay', async () => {
    await server.push(user, a, [create('x1', 10, { kg: 40, reps: 8, rir: 2 })]);
    await server.push(user, a, [put('x1', 30, { kg: 42.5 })]);
    await server.push(user, b, [put('x1', 20, { reps: 10 })]);
    expect((await row('x1')).data).toEqual({ kg: 42.5, reps: 10, rir: 2 });
  });

  it('in the same field the latest edit wins, whatever the order of arrival', async () => {
    await server.push(user, a, [create('x2', 10, { kg: 40, reps: 8 })]);
    await server.push(user, a, [put('x2', 30, { kg: 45 })]);
    const late = await server.push(user, b, [put('x2', 20, { kg: 41, reps: 9 })]);
    expect((await row('x2')).data).toEqual({ kg: 45, reps: 9 });
    // The device that lost learns what is stored without asking again.
    expect(late.issues).toMatchObject([
      { uid: 'x2', status: 'stale', current: { data: { kg: 45, reps: 9 } } },
    ]);
  });

  it('a field can be removed, and an empty value is not the same as removing it', async () => {
    await server.push(user, a, [create('x3', 10, { kg: 40, reps: 8 })]);
    await server.push(user, a, [put('x3', 20, { reps: null }, { unset: ['kg'] })]);
    expect((await row('x3')).data).toEqual({ reps: null });
    expect(statuses(await server.push(user, b, [put('x3', 15, { kg: 50 })]))).toEqual(['stale']);
    expect((await row('x3')).data).toEqual({ reps: null });
  });

  it('a clock in the future does not win forever', async () => {
    const { now } = await server.push(user, a, [create('x4', 9e15, { kg: 1 })]);
    expect(((await row('x4')).field_ts as { kg: number }).kg).toBeLessThanOrEqual(now);
    await server.push(user, b, [put('x4', now + 60_000, { kg: 2 })]);
    expect((await row('x4')).data).toEqual({ kg: 2 });
  });
});

describe('deleting', () => {
  it('leaves a mark and erases the content', async () => {
    await server.push(user, a, [create('d1', 10, { kg: 40 }), del('d1', 20)]);
    expect(await row('d1')).toMatchObject({ data: {}, field_ts: {}, deleted_at: 20 });
    const { changes } = await server.pull(user, b);
    expect(changes.find((c) => c.uid === 'd1')).toMatchObject({ deleted: true, at: 20 });
  });

  it('an edit made after the deletion brings the item back, but only whole', async () => {
    await server.push(user, a, [create('d2', 10, { kg: 40, reps: 8 }), del('d2', 20)]);
    expect(statuses(await server.push(user, b, [put('d2', 30, { kg: 41 })]))).toEqual(['need_full']);
    expect((await row('d2')).deleted_at).toBe(20);
    expect(statuses(await server.push(user, b, [create('d2', 30, { kg: 41, reps: 8 })]))).toEqual([]);
    expect(await row('d2')).toMatchObject({ data: { kg: 41, reps: 8 }, deleted_at: null });
  });

  it('an edit made before the deletion does not', async () => {
    await server.push(user, a, [create('d3', 10, { kg: 40 }), del('d3', 30)]);
    const r = await server.push(user, b, [create('d3', 20, { kg: 41 })]);
    expect(r.issues).toMatchObject([{ status: 'stale', current: { deleted: true } }]);
  });

  it('a deletion older than the last edit is ignored', async () => {
    await server.push(user, a, [create('d4', 10, { kg: 40 }), put('d4', 30, { kg: 45 })]);
    const r = await server.push(user, b, [del('d4', 20)]);
    expect(r.issues).toMatchObject([{ status: 'stale', current: { data: { kg: 45 } } }]);
  });

  it('a mark for something never seen stops an older copy from appearing later', async () => {
    await server.push(user, a, [del('d5', 20)]);
    expect(statuses(await server.push(user, b, [create('d5', 10, { kg: 1 })]))).toEqual(['stale']);
  });

  it('more than 50 at once need an explicit yes', async () => {
    const many = Array.from({ length: 51 }, (_, i) => del(`m${i}`, 10));
    await expect(server.push(user, a, many)).rejects.toThrow('many_deletes');
    expect(await row('m0')).toBeUndefined();
    await server.push(user, a, many, { many: true });
    expect(await row('m0')).toBeDefined();
  });
});

describe('batches', () => {
  it('sending one twice changes nothing, even if someone edited in between', async () => {
    const batch = randomUUID();
    const changes = [create('r1', 9e15, { kg: 1 }), del('r2', 9e15)];
    const first = await server.push(user, a, changes, { batch });
    await server.push(user, b, [put('r1', 9e15, { kg: 2 })]);
    const before = await server.sql(
      'select sync_seq::int as seq, bytes_used::int as bytes from public.profiles where user_id = $1',
      [user.id],
    );
    expect(await server.push(user, a, changes, { batch })).toEqual(first);
    expect((await row('r1')).data).toEqual({ kg: 2 });
    expect(
      await server.sql(
        'select sync_seq::int as seq, bytes_used::int as bytes from public.profiles where user_id = $1',
        [user.id],
      ),
    ).toEqual(before);
  });

  it('an error undoes the whole batch', async () => {
    const big = 'x'.repeat(1024 * 1024);
    const person = await server.ready();
    const changes = Array.from({ length: 21 }, (_, i) => create(`q${i}`, 1, { big }));
    for (let i = 0; i < 18; i += 6) await server.push(person.user, person.device, changes.slice(i, i + 6));
    await expect(server.push(person.user, person.device, changes.slice(18))).rejects.toThrow('quota');
    const digest = await server.call<{ counts: object; bytes: number }>(person.user, 'sync_digest');
    expect(digest.counts).toEqual({ sets: 18 });
    // A full account can still delete.
    await server.push(person.user, person.device, [del('q0', 2)]);
    expect((await server.call<{ bytes: number }>(person.user, 'sync_digest')).bytes).toBeLessThan(
      digest.bytes,
    );
  });

  it('one bad change does not stop the others', async () => {
    const r = await server.push(user, a, [
      create('ok1', 1, { kg: 1 }),
      { kind: 'photos', uid: 'p', op: 'put', at: 1, full: true, set: {} },
      { kind: 'sets', uid: '', op: 'put', at: 1, full: true, set: {} },
      { kind: 'sets', uid: 'n', op: 'put', at: -1, full: true, set: {} },
      { kind: 'sets', uid: 'n', op: 'put', at: 'ayer' as never, full: true, set: {} },
      { kind: 'sets', uid: 'n', op: 'erase' as never, at: 1 },
      { kind: 'sets', uid: 'n', op: 'put', at: 1, full: true },
      { kind: 'sets', uid: 'n', op: 'put', at: 1, full: true, set: [] as never },
      { kind: 'sets', uid: 'ok1', op: 'put', at: 2, set: {}, unset: [null] as never },
      { kind: 'sets', uid: 'n', op: 'put', at: 1, full: true, set: {}, unset: [['kg']] as never },
      'nada' as never,
      null as never,
      create('huge', 1, { big: 'x'.repeat(2 * 1024 * 1024) }),
      create('ok2', 1, { kg: 2 }),
    ]);
    expect(statuses(r)).toEqual([...Array(11).fill('invalid'), 'too_big']);
    expect((await row('ok1')).data).toEqual({ kg: 1 });
    expect((await row('ok2')).data).toEqual({ kg: 2 });
    expect(await row('n')).toBeUndefined();
  });

  it('has a maximum size', async () => {
    const many = Array.from({ length: 501 }, (_, i) => create(`b${i}`, 1, {}));
    await expect(server.push(user, a, many)).rejects.toThrow('batch_too_big');
  });
});

describe('downloading', () => {
  it('goes in order, in pages, and ends', async () => {
    const p = await server.ready();
    await server.push(
      p.user,
      p.device,
      Array.from({ length: 7 }, (_, i) => create(`p${i}`, 1, { i })),
    );
    await server.push(p.user, p.device, [put('p0', 2, { i: 100 })]);
    const seen: string[] = [];
    let after = 0;
    for (
      let page = await server.pull(p.user, p.device, 0, 3);
      ;
      page = await server.pull(p.user, p.device, after, 3)
    ) {
      seen.push(...page.changes.map((c) => c.uid));
      after = page.next;
      if (!page.more) break;
    }
    expect(seen).toEqual(['p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p0']);
    expect(await server.pull(p.user, p.device, after)).toMatchObject({
      changes: [],
      next: after,
      more: false,
    });
  });

  it('pages of large items stay near 1 MB, and an item larger than that still arrives', async () => {
    const p = await server.ready();
    const big = 'x'.repeat(400 * 1024);
    await server.push(p.user, p.device, [
      ...[1, 2, 3, 4].map((i) => create(`g${i}`, 1, { big })),
      create('g5', 1, { big: 'x'.repeat(1500 * 1024) }),
    ]);
    const sizes: number[] = [];
    for (let after = 0, more = true; more;) {
      const page = await server.pull(p.user, p.device, after);
      sizes.push(page.changes.length);
      ({ next: after, more } = page);
    }
    expect(sizes).toEqual([2, 2, 1]);
  });

  it('the digest counts what is alive, per kind', async () => {
    const p = await server.ready();
    await server.push(p.user, p.device, [
      create('s1', 1, { week: 1 }, 'sessions'),
      create('c1', 1, {}),
      create('c2', 1, {}),
      create('c3', 1, {}),
      del('c3', 2),
    ]);
    const digest = await server.call<{ counts: object; bytes: number }>(p.user, 'sync_digest');
    expect(digest.counts).toEqual({ sessions: 1, sets: 2 });
    const [{ real }] = await server.sql('select private.bytes_of($1)::int as real', [p.user.id]);
    expect(digest.bytes).toBe(real);
  });
});

describe('what may be stored', () => {
  it('there is a kind for every table the device tracks', async () => {
    const kinds = (await server.sql<{ kind: string }>('select kind from private.kinds')).map((k) => k.kind);
    expect(kinds).toEqual(expect.arrayContaining([...UID_TABLES, ...KEYED_TABLES]));
    expect(kinds).not.toContain('photos');
  });

  it('health fields and device secrets are refused outside their place', async () => {
    const p = await server.ready();
    const tries: [string, Record<string, unknown>][] = [
      ['settings', { heightCm: 170 }],
      ['settings', { targetWeightKg: 70 }],
      ...DEVICE_FIELDS.settings.flatMap((f): [string, Record<string, unknown>][] => [
        ['settings', { [f]: 'inventado' }],
        ['settings.health', { [f]: 'inventado' }],
      ]),
      ['files', { json: { athlete: { age: 30 } } }],
      ['files', { json: { bodyweightCheckpoints: [] } }],
      ['files', { json: { reported: { lifts: [], bodyMetrics: [] } } }],
      ['sessions', { notes: 'inventado' }],
      ['sessions', { readiness: 3 }],
      ['sets', { bodyweightKg: 70 }],
      ['calendarAdjustments', { note: 'inventado' }],
      ['suggestions', { detail: 'inventado' }],
      ['kickboxing', { notes: 'inventado' }],
      ['dailyLogs', { waterEvents: [] }],
    ];
    const r = await server.push(
      p.user,
      p.device,
      tries.map(([kind, set], i) => create(`h${i}`, 1, set, kind)),
    );
    expect(statuses(r)).toEqual(tries.map(() => 'blocked_field'));
    expect((await server.pull(p.user, p.device)).changes).toEqual([]);
    const fine = await server.push(p.user, p.device, [
      create(
        'program',
        1,
        { json: { meta: { title: 'Plan' }, reported: { lifts: [] } }, origin: 'importado' },
        'files',
      ),
      create('program', 1, { json: { athlete: { age: 30 } } }, 'files.health'),
      create('s', 1, { notes: 'inventado', readiness: 3 }, 'sessions.health'),
    ]);
    expect(fine.issues).toEqual([]);
  });
});
