/**
 * Configuration for the live Supabase tests (`npm run test:remote`).
 *
 * Values come from `.env.test.local`, loaded by vite.config.ts only in the
 * `remote-test` mode. Error messages name variables, never their values, so
 * credentials can't end up in test logs.
 */

/** Vitest mode used by `npm run test:remote`. Only this mode reads `.env.test.local`. */
export const REMOTE_TEST_MODE = 'remote-test'

export const REMOTE_TEST_VARS = [
  'SUPABASE_URL',
  'SUPABASE_PUBLISHABLE_KEY',
  'TEST_USER_A_EMAIL',
  'TEST_USER_A_PASSWORD',
  'TEST_USER_B_EMAIL',
  'TEST_USER_B_PASSWORD',
] as const

export type RemoteTestVar = (typeof REMOTE_TEST_VARS)[number]

export interface RemoteTestConfig {
  url: string
  publishableKey: string
  userA: { email: string; password: string }
  userB: { email: string; password: string }
}

export class RemoteTestConfigError extends Error {
  constructor(problem: string) {
    super(`${problem}\nConfigure the remote tests in .env.test.local (see .env.example and the README, "Remote tests").`)
    this.name = 'RemoteTestConfigError'
  }
}

/** Fragments of the placeholder values in .env.example. */
const PLACEHOLDERS = ['your-project-ref', 'xxxxxxxx', '@example.com', 'change-me']

export function readRemoteTestConfig(env: Readonly<Record<string, string | undefined>>): RemoteTestConfig {
  const value = (name: RemoteTestVar) => env[name]?.trim() ?? ''

  const missing = REMOTE_TEST_VARS.filter((name) => !value(name))
  if (missing.length > 0) {
    throw new RemoteTestConfigError(`Missing remote test variable${missing.length > 1 ? 's' : ''}: ${missing.join(', ')}.`)
  }

  const placeholders = REMOTE_TEST_VARS.filter((name) => PLACEHOLDERS.some((p) => value(name).includes(p)))
  if (placeholders.length > 0) {
    throw new RemoteTestConfigError(`Still set to the .env.example placeholder: ${placeholders.join(', ')}.`)
  }

  let url: URL
  try {
    url = new URL(value('SUPABASE_URL'))
  } catch {
    throw new RemoteTestConfigError('SUPABASE_URL is not a valid URL.')
  }
  if (url.protocol !== 'https:') throw new RemoteTestConfigError('SUPABASE_URL must use https.')

  const key = value('SUPABASE_PUBLISHABLE_KEY')
  if (key.startsWith('sb_secret_')) {
    throw new RemoteTestConfigError(
      'SUPABASE_PUBLISHABLE_KEY is a secret key. Never use secret or service-role keys for tests: they bypass RLS.',
    )
  }
  if (key.split('.').length === 3) {
    throw new RemoteTestConfigError(
      'SUPABASE_PUBLISHABLE_KEY is a legacy JWT key (anon or service_role). Use the publishable key (sb_publishable_…).',
    )
  }
  if (!key.startsWith('sb_publishable_')) {
    throw new RemoteTestConfigError('SUPABASE_PUBLISHABLE_KEY must be a publishable key (sb_publishable_…).')
  }

  const emailA = value('TEST_USER_A_EMAIL')
  const emailB = value('TEST_USER_B_EMAIL')
  for (const [name, email] of [['TEST_USER_A_EMAIL', emailA], ['TEST_USER_B_EMAIL', emailB]] as const) {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new RemoteTestConfigError(`${name} is not an email address.`)
  }
  if (emailA.toLowerCase() === emailB.toLowerCase()) {
    throw new RemoteTestConfigError('TEST_USER_A_EMAIL and TEST_USER_B_EMAIL must be two different accounts.')
  }

  return {
    url: url.origin,
    publishableKey: key,
    userA: { email: emailA, password: value('TEST_USER_A_PASSWORD') },
    userB: { email: emailB, password: value('TEST_USER_B_PASSWORD') },
  }
}

/**
 * The remote test variables found in `loaded` (from Vite's loadEnv), and only
 * those. Variables already set in the shell win, as with Vite's own env files.
 */
export function pickRemoteTestEnv(
  loaded: Readonly<Record<string, string>>,
  current: Readonly<Record<string, string | undefined>>,
): Partial<Record<RemoteTestVar, string>> {
  // A file saved as "UTF-8 with BOM" (PowerShell, Notepad) makes the first key start with U+FEFF.
  const normalised = Object.fromEntries(Object.entries(loaded).map(([k, v]) => [k.replace(/^﻿/, ''), v]))
  const picked: Partial<Record<RemoteTestVar, string>> = {}
  for (const name of REMOTE_TEST_VARS) {
    if (current[name] === undefined && normalised[name] !== undefined) picked[name] = normalised[name]
  }
  return picked
}
