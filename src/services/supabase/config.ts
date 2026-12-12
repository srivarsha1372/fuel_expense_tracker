export interface SupabaseConfig {
  url: string
  key: string
}

export class ConfigError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'ConfigError'
  }
}

function decodeJwtPayload(token: string): Record<string, unknown> | null {
  const part = token.split('.')[1]
  if (!part) return null
  try {
    const base64 = part.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(part.length / 4) * 4, '=')
    return JSON.parse(atob(base64)) as Record<string, unknown>
  } catch {
    return null
  }
}

/**
 * Refuses anything other than a public client key. Service-role / secret keys
 * bypass RLS and must never ship to a browser.
 */
export function assertPublicKey(key: string): void {
  if (key.startsWith('sb_secret_')) {
    throw new ConfigError('A Supabase secret key was configured for the browser. Use the publishable (anon) key instead.')
  }
  if (key.startsWith('sb_publishable_')) return
  const payload = decodeJwtPayload(key)
  if (!payload) throw new ConfigError('The Supabase key is not a recognised publishable or anon key.')
  if (payload.role !== 'anon') {
    throw new ConfigError(`The Supabase key has role "${String(payload.role)}". Only the anon key may be used in the browser.`)
  }
}

/** Returns null when Supabase is not configured (development demo mode). */
export function readSupabaseConfig(env: Record<string, string | boolean | undefined>): SupabaseConfig | null {
  const url = typeof env.VITE_SUPABASE_URL === 'string' ? env.VITE_SUPABASE_URL.trim() : ''
  const rawKey = env.VITE_SUPABASE_PUBLISHABLE_KEY ?? env.VITE_SUPABASE_ANON_KEY
  const key = typeof rawKey === 'string' ? rawKey.trim() : ''
  if (!url && !key) return null
  if (!url || !key) throw new ConfigError('Set both VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY (or VITE_SUPABASE_ANON_KEY).')
  try {
    const parsed = new URL(url)
    if (parsed.protocol !== 'https:' && parsed.hostname !== 'localhost' && parsed.hostname !== '127.0.0.1') {
      throw new ConfigError('VITE_SUPABASE_URL must use https.')
    }
  } catch (e) {
    if (e instanceof ConfigError) throw e
    throw new ConfigError('VITE_SUPABASE_URL is not a valid URL.')
  }
  assertPublicKey(key)
  return { url, key }
}
