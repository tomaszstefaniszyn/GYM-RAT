import { createHash, randomBytes, timingSafeEqual } from 'node:crypto'

export const CLIENT_MAX_AGE = 60 * 60 * 24 * 400
export const CLIENT_COOKIE = 'gr_client'
export const SESSION_CONTEXT_PREFIX = 'session-'

// Current invitations are 43 base64url characters; retain older URL-safe keys.
export function isInviteToken(value: unknown): value is string {
  return typeof value === 'string' && /^[A-Za-z0-9_-]{20,128}$/.test(value)
}

export function isClientId(value: unknown): value is string {
  return typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)
}

export function issueClientCredential() {
  return `s1.${randomBytes(32).toString('base64url')}`
}

export function isClientCredential(value: unknown): value is string {
  return typeof value === 'string' && /^s1\.[A-Za-z0-9_-]{43}$/.test(value)
}

export function credentialDigest(credential: string) {
  return createHash('sha256').update('gymrat-client-session-v1\0').update(credential).digest('hex')
}

export function inviteDigest(token: string) {
  return createHash('sha256').update('gymrat-client-invite-v1\0').update(token).digest('hex')
}

export function inviteMatchesDigest(token: string, digest: string) {
  if (!/^[0-9a-f]{64}$/.test(digest)) return false
  return timingSafeEqual(Buffer.from(inviteDigest(token), 'hex'), Buffer.from(digest, 'hex'))
}

// Prefix separates internal verifiers from user-facing invitation credentials.
export function storedInviteDigest(token: string) {
  return `h1.${inviteDigest(token)}`
}

export function isStoredInviteDigest(value: unknown): value is string {
  return typeof value === 'string' && /^h1\.[0-9a-f]{64}$/.test(value)
}

export function issueInviteToken() {
  return randomBytes(32).toString('base64url')
}
