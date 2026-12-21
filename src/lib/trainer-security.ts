import { createHash, createHmac, timingSafeEqual } from 'node:crypto'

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

/** A different key from the legacy cookie; rotating either credential invalidates all sessions. */
export function trainerSigningKey(secret: unknown, password: unknown): Buffer | null {
  if (typeof secret !== 'string' || secret.trim().length < MIN_SESSION_SECRET_LENGTH ||
      !validTrainerPassword(password)) return null
  return createHmac('sha256', secret.trim())
    .update('gymrat-trainer-session-v2\0')
    .update(password)
    .digest()
}

export function issueTrainerToken(email: string, key: Buffer, now = Math.floor(Date.now() / 1000)): string {
  const payload: TrainerPayload = { email, exp: now + TRAINER_MAX_AGE }
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url')
  const sig = createHmac('sha256', key).update(body).digest('base64url')
  return `${body}.${sig}`
}

export function verifyTrainerToken(
  token: string | null | undefined,
  key: Buffer | null,
  isAllowed: (email: string) => boolean,
  now = Math.floor(Date.now() / 1000),
): TrainerPayload | null {
  if (!token || !key || token.length > 2048) return null
  const parts = token.split('.')
  if (parts.length !== 2) return null
  const [body, sig] = parts
  if (!body || !sig || !/^[A-Za-z0-9_-]+$/.test(body) || !/^[A-Za-z0-9_-]{43}$/.test(sig)) return null
  const expected = createHmac('sha256', key).update(body).digest('base64url')
  if (!timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null
  try {
    const payload = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as TrainerPayload
    if (typeof payload?.email !== 'string' || !Number.isSafeInteger(payload.exp) ||
        payload.exp <= now || payload.exp > now + TRAINER_MAX_AGE || !isAllowed(payload.email)) return null
    return payload
  } catch {
    return null
  }
}
