import { randomUUID } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import pg from 'pg';

/**
 * The server, for tests. By default a Postgres that runs inside Node (PGlite) with the few pieces of
 * Supabase that the migrations use. With SERVER_DB_URL, a real local Supabase: CI runs both.
 */

type Row = Record<string, unknown>;
type Run = <T = Row>(text: string, params?: unknown[]) => Promise<T[]>;
export interface User {
  id: string;
  email: string;
  session: string;
}

/** What Supabase brings. Default grants are the old, open ones: the migrations must close them. */
const SUPABASE = `
  create role anon; create role authenticated; create role service_role bypassrls;
  create role supabase_auth_admin;
  grant usage on schema public to anon, authenticated, service_role, supabase_auth_admin;
  alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
  alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
  alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
  create schema auth;
  grant usage on schema auth to anon, authenticated, service_role;
  create table auth.users (
    id uuid primary key, email text unique, raw_user_meta_data jsonb,
    created_at timestamptz default now(), last_sign_in_at timestamptz);
  create table auth.sessions (
    id uuid primary key, user_id uuid not null references auth.users (id) on delete cascade);
  create function auth.jwt() returns jsonb language sql stable as
    $$ select nullif(current_setting('request.jwt.claims', true), '')::jsonb $$;
  create function auth.uid() returns uuid language sql stable as $$ select (auth.jwt() ->> 'sub')::uuid $$;
  grant execute on all functions in schema auth to public;
`;

const MIGRATIONS = new URL('../migrations/', import.meta.url);
export const migrations = () =>
  readdirSync(MIGRATIONS)
    .filter((f) => f.endsWith('.sql'))
    .sort()
    .map((f) => readFileSync(new URL(f, MIGRATIONS), 'utf8'));

export class Server {
  private constructor(
    /** As the owner of the database. */
    readonly sql: Run,
    private readonly transaction: <T>(fn: (run: Run) => Promise<T>) => Promise<T>,
    readonly close: () => Promise<void>,
  ) {}

  static async start(): Promise<Server> {
    const url = process.env.SERVER_DB_URL;
    if (url) {
      const pool = new pg.Pool({ connectionString: url, max: 4 });
      return new Server(
        async (text, params) => (await pool.query(text, params)).rows,
        async (fn) => {
          const client = await pool.connect();
          try {
            await client.query('begin');
            const out = await fn(async (text, params) => (await client.query(text, params)).rows);
            await client.query('commit');
            return out;
          } catch (e) {
            await client.query('rollback');
            throw e;
          } finally {
            client.release();
          }
        },
        () => pool.end(),
      );
    }
    const db = await PGlite.create();
    await db.exec(SUPABASE);
    for (const m of migrations()) await db.exec(m);
    return new Server(
      async <T>(text: string, params?: unknown[]) => (await db.query<T>(text, params)).rows,
      (fn) =>
        db.transaction((tx) => fn(async <T>(t: string, p?: unknown[]) => (await tx.query<T>(t, p)).rows)),
      () => db.close(),
    );
  }

  /** Runs with the permissions of a signed-in person, or of nobody (null), as the API does. */
  as<T>(user: User | null, fn: (run: Run) => Promise<T>): Promise<T> {
    return this.transaction(async (run) => {
      const claims = user
        ? { sub: user.id, session_id: user.session, role: 'authenticated' }
        : { role: 'anon' };
      await run(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify(claims)]);
      await run(`set local role ${user ? 'authenticated' : 'anon'}`);
      return fn(run);
    });
  }

  /** Calls a function by name, as `POST /rpc/<name>` does. */
  async call<T = Row>(user: User | null, name: string, args: Row = {}): Promise<T> {
    const keys = Object.keys(args);
    const list = keys.map((k, i) =>
      args[k] !== null && typeof args[k] === 'object'
        ? `${k} => $${i + 1}::text::jsonb`
        : `${k} => $${i + 1}`,
    );
    const values = keys.map((k) =>
      args[k] !== null && typeof args[k] === 'object' ? JSON.stringify(args[k]) : args[k],
    );
    const rows = await this.as(user, (run) =>
      run<{ out: T }>(`select public.${name}(${list.join(', ')}) as out`, values),
    );
    return rows[0].out;
  }

  async invite(email: string) {
    await this.sql('insert into public.invites (email) values ($1) on conflict do nothing', [email]);
  }

  /** An invited person who just signed in with Google. */
  async person(name = 'persona'): Promise<User> {
    const user = { id: randomUUID(), email: `${name}-${randomUUID().slice(0, 8)}@example.com`, session: '' };
    await this.invite(user.email);
    await this.sql(
      'insert into auth.users (id, email, raw_user_meta_data) values ($1, $2, $3::text::jsonb)',
      [user.id, user.email, JSON.stringify({ full_name: name })],
    );
    return this.signIn(user);
  }

  async signIn(user: User): Promise<User> {
    const session = randomUUID();
    await this.sql('insert into auth.sessions (id, user_id) values ($1, $2)', [session, user.id]);
    return { ...user, session };
  }

  consent(user: User, purpose: 'account' | 'health', granted = true) {
    return this.call(user, 'set_consent', {
      p_purpose: purpose,
      p_granted: granted,
      p_policy_version: '2027-01',
    });
  }

  /** A person who authorized everything, with one device. */
  async ready(name?: string): Promise<{ user: User; device: string }> {
    const user = await this.person(name);
    await this.consent(user, 'account');
    await this.consent(user, 'health');
    return { user, device: await this.device(user) };
  }

  async device(user: User, label = 'iPhone'): Promise<string> {
    const id = randomUUID();
    await this.call(user, 'register_device', { p_device: id, p_label: label });
    return id;
  }

  push(user: User, device: string, changes: Change[], opts: { batch?: string; many?: boolean } = {}) {
    return this.call<PushResult>(user, 'sync_push', {
      p_device: device,
      p_batch: opts.batch ?? randomUUID(),
      p_changes: changes,
      p_many_deletes: opts.many ?? false,
    });
  }

  pull(user: User, device: string, after = 0, limit = 500) {
    return this.call<PullResult>(user, 'sync_pull', { p_device: device, p_after: after, p_limit: limit });
  }
}

export interface Change {
  kind: string;
  uid: string;
  op: 'put' | 'del';
  at: number;
  set?: Row;
  unset?: string[];
  full?: boolean;
}
export interface Item {
  kind: string;
  uid: string;
  seq: number;
  at: number;
  data?: Row;
  deleted?: true;
}
export interface PushResult {
  seq: number;
  now: number;
  issues: { kind: string; uid: string; status: string; current?: Item }[];
}
export interface PullResult {
  changes: Item[];
  next: number;
  more: boolean;
  consents: { account: boolean; health: boolean };
}
