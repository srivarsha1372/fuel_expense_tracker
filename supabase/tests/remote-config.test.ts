import { describe, expect, it } from 'vitest'
import { pickRemoteTestEnv, readRemoteTestConfig, REMOTE_TEST_VARS, RemoteTestConfigError } from './remote-config'

// Fake values for the validator only; nothing here is a real credential.
const valid = {
  SUPABASE_URL: 'https://abcdefghijklmnop.supabase.co',
  SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_TESTKEY123',
  TEST_USER_A_EMAIL: 'fuellog-test-a@test.invalid',
  TEST_USER_A_PASSWORD: 'pw-a-SECRET-1',
  TEST_USER_B_EMAIL: 'fuellog-test-b@test.invalid',
  TEST_USER_B_PASSWORD: 'pw-b-SECRET-2',
}

/** Runs the validator and returns its error message (fails the test if it doesn't throw). */
function problem(env: Record<string, string | undefined>): string {
  try {
    readRemoteTestConfig(env)
  } catch (e) {
    expect(e).toBeInstanceOf(RemoteTestConfigError)
    const message = (e as Error).message
    // Error messages must never echo credentials.
    for (const secret of [env.SUPABASE_PUBLISHABLE_KEY, env.TEST_USER_A_PASSWORD, env.TEST_USER_B_PASSWORD, env.TEST_USER_A_EMAIL]) {
      if (secret && secret.length > 4) expect(message).not.toContain(secret)
    }
    return message
  }
  throw new Error('expected a configuration error')
}

describe('remote test configuration', () => {
  it('accepts a complete configuration', () => {
    const c = readRemoteTestConfig(valid)
    expect(c.url).toBe('https://abcdefghijklmnop.supabase.co')
    expect(c.userA.email).toBe(valid.TEST_USER_A_EMAIL)
    expect(c.userB.password).toBe(valid.TEST_USER_B_PASSWORD)
  })

  it('fails clearly when nothing is configured, listing all six variables', () => {
    const message = problem({})
    for (const name of REMOTE_TEST_VARS) expect(message).toContain(name)
    expect(message).toMatch(/\.env\.test\.local/)
  })

  it('names only the missing or blank variables', () => {
    const message = problem({ ...valid, TEST_USER_B_PASSWORD: undefined, SUPABASE_URL: '   ' })
    expect(message).toMatch(/Missing remote test variables: SUPABASE_URL, TEST_USER_B_PASSWORD\./)
  })

  it('rejects values left at the .env.example placeholders', () => {
    expect(problem({ ...valid, SUPABASE_URL: 'https://your-project-ref.supabase.co' })).toMatch(/placeholder: SUPABASE_URL/)
    expect(problem({ ...valid, TEST_USER_A_EMAIL: 'test-user-a@example.com' })).toMatch(/placeholder: TEST_USER_A_EMAIL/)
  })

  it('rejects secret keys without printing them', () => {
    expect(problem({ ...valid, SUPABASE_PUBLISHABLE_KEY: 'sb_secret_REALLYSECRET' })).toMatch(/secret key/)
  })

  it('rejects legacy JWT keys, including service_role', () => {
    const jwt = 'eyJhbGciOiJIUzI1NiJ9.eyJyb2xlIjoic2VydmljZV9yb2xlIn0.signature'
    expect(problem({ ...valid, SUPABASE_PUBLISHABLE_KEY: jwt })).toMatch(/legacy JWT/)
  })

  it('rejects anything that is not a publishable key', () => {
    expect(problem({ ...valid, SUPABASE_PUBLISHABLE_KEY: 'not-a-key' })).toMatch(/must be a publishable key/)
  })

  it('requires an https URL', () => {
    expect(problem({ ...valid, SUPABASE_URL: 'http://abcdefghijklmnop.supabase.co' })).toMatch(/https/)
    expect(problem({ ...valid, SUPABASE_URL: 'not a url' })).toMatch(/not a valid URL/)
  })

  it('requires two different, valid test accounts', () => {
    expect(problem({ ...valid, TEST_USER_B_EMAIL: valid.TEST_USER_A_EMAIL.toUpperCase() })).toMatch(/two different accounts/)
    expect(problem({ ...valid, TEST_USER_A_EMAIL: 'not-an-email' })).toMatch(/TEST_USER_A_EMAIL is not an email/)
  })
})

describe('loading remote test variables', () => {
  it('keeps only the six remote test variables', () => {
    const picked = pickRemoteTestEnv({ ...valid, VITE_SUPABASE_URL: 'https://app.example', PATH: '/bin', OTHER: 'x' }, {})
    expect(Object.keys(picked).sort()).toEqual([...REMOTE_TEST_VARS].sort())
  })

  it('reads a file saved with a UTF-8 byte-order mark (Windows editors)', () => {
    const { SUPABASE_URL, ...rest } = valid
    expect(pickRemoteTestEnv({ '﻿SUPABASE_URL': SUPABASE_URL, ...rest }, {}).SUPABASE_URL).toBe(SUPABASE_URL)
  })

  it('lets variables already set in the shell take precedence', () => {
    const picked = pickRemoteTestEnv(valid, { SUPABASE_URL: 'https://override.supabase.co', TEST_USER_A_PASSWORD: '' })
    expect(picked).not.toHaveProperty('SUPABASE_URL')
    expect(picked).not.toHaveProperty('TEST_USER_A_PASSWORD') // explicitly blank in the shell stays blank
    expect(picked.TEST_USER_B_EMAIL).toBe(valid.TEST_USER_B_EMAIL)
  })
})
