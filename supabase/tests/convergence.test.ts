import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Server, type Change, type Item, type User } from './server';

/**
 * Several devices edit at random, offline, and sync in any order, with answers that get lost on the way.
 * In the end all of them, and the server, must hold the same, and no edit may be lost.
 */

let server: Server;
beforeAll(async () => {
  server = await Server.start();
}, 60_000);
afterAll(() => server?.close());

type Row = Record<string, unknown>;

/** Same sequence for the same seed, so a failure can be repeated. */
function random(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** The part of the app that part 3 of the design will build, reduced to its rules. */
class Device {
  rows = new Map<string, Row>();
  outbox: Change[] = [];
  position = 0;
  private flight: { batch: string; changes: Change[] } | null = null;

  constructor(
    private readonly user: User,
    private readonly id: string,
    private readonly next: () => number,
  ) {}

  edit(uid: string, set: Row, at: number) {
    const isNew = !this.rows.has(uid);
    this.rows.set(uid, { ...this.rows.get(uid), ...set });
    this.outbox.push({ kind: 'sets', uid, op: 'put', at, set, ...(isNew && { full: true }) });
  }
  delete(uid: string, at: number) {
    this.rows.delete(uid);
    this.outbox.push({ kind: 'sets', uid, op: 'del', at });
  }

  /** What was received, except the fields with a change still to be sent. */
  private receive(c: Item) {
    const mine = this.outbox.filter((o) => o.uid === c.uid);
    if (c.deleted) {
      if (!mine.length) this.rows.delete(c.uid);
      return;
    }
    if (mine.some((o) => o.op === 'del')) return;
    const kept = Object.assign({}, ...mine.map((o) => o.set));
    this.rows.set(c.uid, { ...c.data, ...kept });
  }

  async sync() {
    while (this.outbox.length || this.flight) {
      this.flight ??= { batch: uuid(this.next), changes: this.outbox.slice(0, 20) };
      const { batch, changes } = this.flight;
      const { issues } = await server.push(this.user, this.id, changes, { batch });
      // The answer may never arrive: the same batch goes again next time.
      if (this.next() < 0.2) return;
      this.outbox = this.outbox.slice(changes.length);
      this.flight = null;
      const whole = new Set(issues.filter((i) => i.status === 'need_full').map((i) => i.uid));
      for (const uid of whole) {
        const row = this.rows.get(uid);
        const at = Math.max(...changes.filter((c) => c.uid === uid).map((c) => c.at));
        if (row) this.outbox.unshift({ kind: 'sets', uid, op: 'put', at, set: row, full: true });
      }
      for (const i of issues) if (i.status === 'stale' && !whole.has(i.uid)) this.receive(i.current!);
    }
    for (let more = true; more;) {
      const page = await server.pull(this.user, this.id, this.position, 7);
      page.changes.forEach((c) => this.receive(c));
      this.position = page.next;
      more = page.more;
    }
  }
}
const uuid = (next: () => number) =>
  'xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx'.replace(/x/g, () => Math.floor(next() * 16).toString(16));

describe('devices that drift apart', () => {
  it.each(Array.from({ length: 25 }, (_, i) => i + 1))(
    'end up equal, with nothing lost (seed %i)',
    async (seed) => {
      const next = random(seed);
      const pick = <T>(xs: readonly T[]) => xs[Math.floor(next() * xs.length)];
      const { user, device } = await server.ready();
      const devices = [new Device(user, device, next)];
      for (let i = 0; i < 2; i++) devices.push(new Device(user, await server.device(user), next));

      const edits = new Map<string, { at: number; op: 'put' | 'del'; set?: Row }[]>();
      const note = (uid: string, e: { at: number; op: 'put' | 'del'; set?: Row }) =>
        edits.set(uid, [...(edits.get(uid) ?? []), e]);
      let now = 1_000;
      let made = 0;
      for (let step = 0; step < 120; step++) {
        const d = pick(devices);
        now += 1 + Math.floor(next() * 5);
        const known = [...d.rows.keys()];
        const what = next();
        if (what < 0.25 || !known.length) {
          const uid = `n${++made}`;
          const set = { kg: step, reps: step, rir: step };
          d.edit(uid, set, now);
          note(uid, { at: now, op: 'put', set });
        } else if (what < 0.75) {
          const uid = pick(known);
          const set = { [pick(['kg', 'reps', 'rir'])]: `${step}` };
          d.edit(uid, set, now);
          note(uid, { at: now, op: 'put', set });
        } else if (what < 0.85) {
          const uid = pick(known);
          d.delete(uid, now);
          note(uid, { at: now, op: 'del' });
        } else await d.sync();
      }
      // Rounds until nobody has anything left: an answer can be lost in any of them.
      for (let round = 0; round < 12; round++) for (const d of devices) await d.sync();

      const stored = await server.sql<{ uid: string; data: Row }>(
        'select uid, data from public.records where user_id = $1 and deleted_at is null order by uid',
        [user.id],
      );
      const sorted = (m: Map<string, Row>) => [...m].sort(([x], [y]) => (x < y ? -1 : 1));
      for (const d of devices) {
        expect(d.outbox).toEqual([]);
        expect(sorted(d.rows)).toEqual(
          stored.map((r) => [r.uid, r.data]).sort(([x], [y]) => (x < y ? -1 : 1)),
        );
      }
      const alive = new Map(stored.map((r) => [r.uid, r.data]));
      for (const [uid, list] of edits) {
        const byTime = [...list].sort((x, y) => x.at - y.at);
        const last = byTime[byTime.length - 1];
        expect([uid, alive.has(uid)]).toEqual([uid, last.op === 'put']);
        if (!list.some((e) => e.op === 'del'))
          expect(alive.get(uid)).toEqual(Object.assign({}, ...byTime.map((e) => e.set)));
      }
    },
  );
});
