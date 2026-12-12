import { createDemoAuth, createSupabaseAuth, type AuthService } from './auth'
import type { Repository } from './repository'
import { createSupabaseClient } from './supabase/client'
import { ConfigError, readSupabaseConfig, type SupabaseConfig } from './supabase/config'
import { createSupabaseRepository } from './supabase/supabaseRepository'

export type BackendMode = 'supabase' | 'demo' | 'unconfigured'

let config: SupabaseConfig | null = null
let configError: ConfigError | null = null
try {
  config = readSupabaseConfig(import.meta.env)
} catch (e) {
  configError = e instanceof ConfigError ? e : new ConfigError('Invalid Supabase configuration.')
}

// Demo data is a development convenience only. Production builds require Supabase.
const demoAllowed = import.meta.env.DEV
const mode: BackendMode = config ? 'supabase' : !configError && demoAllowed ? 'demo' : 'unconfigured'
if (mode === 'unconfigured' && !configError) {
  configError = new ConfigError('Supabase is not configured. Set VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY.')
}

/** Defers loading the demo module so production bundles never include mock data. */
function lazyRepository(load: () => Promise<Repository>): Repository {
  let instance: Promise<Repository> | undefined
  const get = () => (instance ??= load())
  return new Proxy({} as Repository, {
    get: (_target, key: keyof Repository) =>
      async (...args: unknown[]) => {
        const repo = await get()
        return (repo[key] as (...a: unknown[]) => Promise<unknown>)(...args)
      },
  })
}

function unavailableRepository(): Repository {
  return lazyRepository(() => Promise.reject(configError ?? new ConfigError('Backend unavailable.')))
}

const supabase = config ? createSupabaseClient(config) : null

// import.meta.env.DEV is a build-time constant, so production builds drop this import entirely.
const loadDemoRepository = import.meta.env.DEV
  ? () => import('./mock/mockRepository').then((m) => m.createMockRepository())
  : null

export const backend = { mode, configError }

export const repository: Repository = supabase
  ? createSupabaseRepository(supabase)
  : mode === 'demo' && loadDemoRepository
    ? lazyRepository(loadDemoRepository)
    : unavailableRepository()

export const authService: AuthService = supabase ? createSupabaseAuth(supabase) : createDemoAuth()

export * from './repository'
