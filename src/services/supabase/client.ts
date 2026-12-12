import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import type { Database } from './database.types'
import type { SupabaseConfig } from './config'

export type FuelLogSupabaseClient = SupabaseClient<Database>

export function createSupabaseClient(config: SupabaseConfig): FuelLogSupabaseClient {
  return createClient<Database>(config.url, config.key, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
      // PKCE keeps tokens out of URL fragments for email confirmation and password reset links.
      flowType: 'pkce',
      storageKey: 'fuellog-auth',
    },
  })
}
