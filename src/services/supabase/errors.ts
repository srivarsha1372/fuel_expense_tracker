import { RepositoryError, ValidationError } from '../repository'

/** Shape shared by PostgrestError and AuthError-like objects. */
export interface DbErrorLike {
  code?: string
  message: string
  details?: string | null
  hint?: string | null
}

const UNIQUE_MESSAGES: Record<string, { message: string; field?: string }> = {
  fuel_entries_motorcycle_odometer_key: { message: 'Another fill-up already has this odometer reading.', field: 'odometerKm' },
  motorcycles_user_registration_key: { message: 'You already have a motorcycle with this registration number.', field: 'registrationNumber' },
  motorcycles_one_primary_per_user: { message: 'Another motorcycle is already primary. Try again.' },
}

export function isPrimaryKeyConflict(err: DbErrorLike): boolean {
  return err.code === '23505' && /_pkey\b/.test(err.message)
}

/** Translates database errors into user-facing errors without leaking internals. */
export function mapDbError(err: DbErrorLike, online = typeof navigator === 'undefined' || navigator.onLine): Error {
  if (!online) return new RepositoryError('You’re offline. This wasn’t saved — try again when you’re connected.', { retryable: true })

  switch (err.code) {
    case '23505': {
      const hit = Object.entries(UNIQUE_MESSAGES).find(([constraint]) => err.message.includes(constraint))
      return hit ? new ValidationError(hit[1].message, hit[1].field) : new ValidationError('This record already exists.')
    }
    case 'P0001':
      switch (err.hint) {
        case 'odometer_order':
          return new ValidationError('This odometer reading conflicts with the order of your other fill-ups.', 'odometerKm')
        case 'odometer_below_initial':
          return new ValidationError('Odometer can’t be below the reading when this bike was added.', 'odometerKm')
        case 'initial_odometer_above_fill':
          return new ValidationError('Some fill-ups have a lower odometer reading than this. Use a lower starting odometer.', 'initialOdometerKm')
      }
      return new ValidationError(err.message)
    case '23503':
      return new ValidationError('That motorcycle no longer exists. Refresh and try again.', 'motorcycleId')
    case '23514':
    case '22003':
    case '22P02':
      return new ValidationError('Some values are outside the allowed range.')
    case '42501':
    case 'PGRST301':
      return new RepositoryError('You don’t have permission to do that. Try signing in again.')
    case 'PGRST116':
      return new RepositoryError('That record could not be found.')
  }
  if (/fetch|network|Failed to fetch|Load failed/i.test(err.message)) {
    return new RepositoryError('Couldn’t reach the server. Check your connection and try again.', { retryable: true })
  }
  return new RepositoryError('Something went wrong on the server. Please try again.', { retryable: true, cause: err })
}
