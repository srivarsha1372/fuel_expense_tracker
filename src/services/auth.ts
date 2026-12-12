import type { AuthError } from '@supabase/supabase-js'
import type { FuelLogSupabaseClient } from './supabase/client'

export interface AuthUser {
  id: string
  email: string | null
}

export type AuthEvent = 'SIGNED_IN' | 'SIGNED_OUT' | 'PASSWORD_RECOVERY' | 'OTHER'

export interface AuthService {
  getUser(): Promise<AuthUser | null>
  onChange(cb: (user: AuthUser | null, event: AuthEvent) => void): () => void
  signIn(email: string, password: string): Promise<void>
  /** Resolves `needsConfirmation: true` when the project requires email confirmation. */
  signUp(email: string, password: string): Promise<{ needsConfirmation: boolean }>
  signOut(): Promise<void>
  sendPasswordReset(email: string): Promise<void>
  updatePassword(password: string): Promise<void>
}

export class AuthFailure extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'AuthFailure'
  }
}

const AUTH_MESSAGES: Record<string, string> = {
  invalid_credentials: 'Incorrect email or password.',
  email_not_confirmed: 'Confirm your email address first — check your inbox for the link.',
  user_already_exists: 'An account with this email already exists. Sign in instead.',
  email_exists: 'An account with this email already exists. Sign in instead.',
  weak_password: 'Choose a stronger password (at least 8 characters, mixing letters and numbers).',
  same_password: 'Your new password must be different from the old one.',
  over_request_rate_limit: 'Too many attempts. Wait a minute and try again.',
  over_email_send_rate_limit: 'Too many emails sent. Wait a few minutes and try again.',
  signup_disabled: 'New sign-ups are currently disabled.',
}

export function mapAuthError(error: Pick<AuthError, 'message'> & { code?: string }): AuthFailure {
  if (typeof navigator !== 'undefined' && !navigator.onLine) return new AuthFailure('You’re offline. Connect to the internet and try again.')
  const known = error.code ? AUTH_MESSAGES[error.code] : undefined
  if (known) return new AuthFailure(known)
  if (/invalid login credentials/i.test(error.message)) return new AuthFailure(AUTH_MESSAGES.invalid_credentials!)
  if (/fetch|network/i.test(error.message)) return new AuthFailure('Couldn’t reach the server. Check your connection.')
  return new AuthFailure('Something went wrong. Please try again.')
}

export function createSupabaseAuth(supabase: FuelLogSupabaseClient): AuthService {
  const toUser = (u: { id: string; email?: string | null } | null | undefined): AuthUser | null =>
    u ? { id: u.id, email: u.email ?? null } : null
  const origin = () => window.location.origin

  return {
    async getUser() {
      const { data } = await supabase.auth.getSession()
      return toUser(data.session?.user)
    },
    onChange(cb) {
      const { data } = supabase.auth.onAuthStateChange((event, session) => {
        const mapped: AuthEvent =
          event === 'SIGNED_IN' || event === 'SIGNED_OUT' || event === 'PASSWORD_RECOVERY' ? event : 'OTHER'
        cb(toUser(session?.user), mapped)
      })
      return () => data.subscription.unsubscribe()
    },
    async signIn(email, password) {
      const { error } = await supabase.auth.signInWithPassword({ email, password })
      if (error) throw mapAuthError(error)
    },
    async signUp(email, password) {
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: { emailRedirectTo: `${origin()}/` },
      })
      if (error) throw mapAuthError(error)
      return { needsConfirmation: !data.session }
    },
    async signOut() {
      const { error } = await supabase.auth.signOut()
      if (error) throw mapAuthError(error)
    },
    async sendPasswordReset(email) {
      const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${origin()}/reset-password` })
      if (error) throw mapAuthError(error)
    },
    async updatePassword(password) {
      const { error } = await supabase.auth.updateUser({ password })
      if (error) throw mapAuthError(error)
    },
  }
}

/** Development-only: a permanently signed-in local user for the demo data. */
export function createDemoAuth(): AuthService {
  const user: AuthUser = { id: 'demo-user', email: 'demo@fuellog.local' }
  const unsupported = async () => {
    throw new AuthFailure('Accounts are unavailable in demo mode. Configure Supabase to enable sign-in.')
  }
  return {
    getUser: async () => user,
    onChange: () => () => {},
    signIn: unsupported,
    signUp: unsupported,
    signOut: unsupported,
    sendPasswordReset: unsupported,
    updatePassword: unsupported,
  }
}
