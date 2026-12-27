import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto'

export const TRAINER_MAX_AGE = 60 * 60 * 24 * 7
export const MIN_TRAINER_PASSWORD_LENGTH = 16
export const MAX_TRAINER_PASSWORD_LENGTH = 1024
export const MIN_SESSION_SECRET_LENGTH = 32

export type TrainerPayload = { email: string; exp: number }

export function validTrainerPassword(value: unknown): value is string {
  return typeof value === 'string' &&
    value.trim().length >= MIN_TRAINER_PASSWORD_LENGTH &&
    value.length <= MAX_TRAINER_PASSWORD_LENGTH
}

export function passwordMatches(input: unknown, configured: unknown): boolean {
  if (!validTrainerPassword(configured) || typeof input !== 'string' ||
      input.length > MAX_TRAINER_PASSWORD_LENGTH) return false
  const hash = (value: string) => createHash('sha256').update(value).digest()
  return timingSafeEqual(hash(input), hash(configured))
}

/** Derive a dedicated key; rotating either credential invalidates all sessions. */
export function trainerSessionKey(secret: unknown, password: unknown): Buffer | null {
  if (typeof secret !== 'string' || secret.trim().length < MIN_SESSION_SECRET_LENGTH ||
      !validTrainerPassword(password)) return null
  return createHmac('sha256', secret.trim())
    .update('gymrat-trainer-session-v3\0')
    .update(password)
    .digest()
}

/** The cookie is a random bearer credential, not a self-contained signed identity. */
export function issueTrainerCredential() {
  return `t1.${randomBytes(32).toString('base64url')}`
}

export function isTrainerCredential(value: unknown): value is string {
  return typeof value === 'string' && /^t1\.[A-Za-z0-9_-]{43}$/.test(value)
}

/** A keyed digest binds every stored session to the current password and session secret. */
export function trainerSessionDigest(credential: string, key: Buffer) {
  return createHmac('sha256', key).update('gymrat-trainer-credential-v1\0').update(credential).digest('hex')
}
