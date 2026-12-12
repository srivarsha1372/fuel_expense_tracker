/**
 * Local Postgres (PGlite, WASM) that mimics the parts of Supabase the
 * migrations rely on: the auth schema, auth.uid(), and the anon /
 * authenticated / service_role roles with Supabase's default grants.
 * Lets RLS and ownership rules be tested without Docker or a cloud project.
 */
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { PGlite, type Transaction } from '@electric-sql/pglite'

// FUELLOG_MIGRATIONS_DIR lets a mutation check run the suite against a deliberately weakened copy.
const MIGRATIONS_DIR = process.env.FUELLOG_MIGRATIONS_DIR ?? fileURLToPath(new URL('../migrations', import.meta.url))

const SUPABASE_SHIM = `
  create schema auth;
  create table auth.users (id uuid primary key, email text);

  create role anon nologin noinherit;
  create role authenticated nologin noinherit;
  create role service_role nologin noinherit bypassrls;

  -- Same definition Supabase uses: reads the subject from the request JWT claims.
  create function auth.uid() returns uuid language sql stable as $$
    select coalesce(
      nullif(current_setting('request.jwt.claim.sub', true), ''),
      (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub')
    )::uuid
  $$;

  grant usage on schema auth to anon, authenticated, service_role;
  grant usage on schema public to anon, authenticated, service_role;
  grant execute on function auth.uid() to anon, authenticated, service_role;

  -- Supabase grants broad default privileges; the migrations must lock them down.
  alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
  alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
  alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
`

export async function createTestDatabase(): Promise<PGlite> {
  const db = new PGlite()
  await db.exec(SUPABASE_SHIM)
  const files = readdirSync(MIGRATIONS_DIR).filter((f) => f.endsWith('.sql')).sort()
  for (const file of files) await db.exec(readFileSync(join(MIGRATIONS_DIR, file), 'utf8'))
  return db
}

export async function createUser(db: PGlite, id: string, email: string) {
  await db.query('insert into auth.users (id, email) values ($1, $2)', [id, email])
}

type Role = { role: 'authenticated'; userId: string } | { role: 'anon' } | { role: 'service_role' }

/** Runs `fn` inside a transaction as the given API role, exactly as PostgREST would. */
export async function as<T>(db: PGlite, who: Role, fn: (tx: Transaction) => Promise<T>): Promise<T> {
  return db.transaction(async (tx) => {
    const claims = who.role === 'authenticated' ? { sub: who.userId, role: 'authenticated' } : { role: who.role }
    await tx.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify(claims)])
    await tx.exec(`set local role ${who.role}`)
    return fn(tx)
  })
}

/** Resolves with the Postgres error (code + message) the callback raised, or fails if none was raised. */
export async function expectPgError(promise: Promise<unknown>): Promise<{ code: string; message: string }> {
  try {
    await promise
  } catch (e) {
    const err = e as { code?: string; message: string }
    return { code: err.code ?? '', message: err.message }
  }
  throw new Error('Expected a database error but the statement succeeded')
}
