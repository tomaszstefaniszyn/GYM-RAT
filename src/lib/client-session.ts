import 'server-only'
import { cookies } from 'next/headers'
import { and, eq, gt, lte, sql } from 'drizzle-orm'
import { getClientByToken, getClientRow } from './data'
import { getDb } from './db'
import { clientSessions } from './schema'
import {
  CLIENT_COOKIE, CLIENT_MAX_AGE, SESSION_CONTEXT_PREFIX, credentialDigest,
  inviteDigest, inviteMatchesDigest, isClientCredential, isClientId, isInviteToken,
  issueClientCredential,
} from './client-security'

function cookieOptions() {
  return { httpOnly: true, sameSite: 'lax' as const, secure: process.env.NODE_ENV === 'production', path: '/' }
}

type Client = NonNullable<Awaited<ReturnType<typeof getClientRow>>>

/** Legacy cookies can be upgraded without asking a client to request a new invitation. */
export async function getClientSession(): Promise<{ client: Client; legacy: boolean } | null> {
  const value = (await cookies()).get(CLIENT_COOKIE)?.value
  if (isClientCredential(value)) {
    const db = await getDb()
    const [session] = await db.select().from(clientSessions).where(and(
      eq(clientSessions.digest, credentialDigest(value)), gt(clientSessions.expiresAt, sql`now()`),
    ))
    if (!session) return null
    const client = await getClientRow(session.clientId, { migrate: false })
    if (!client || client.removedAt || !inviteMatchesDigest(client.token, session.inviteDigest)) return null
    return { client, legacy: false }
  }
  if (isInviteToken(value)) {
    const client = await getClientByToken(value)
    if (client) return { client, legacy: true }
  }
  return null
}

/** Issue an independent opaque credential. Only its digest, never the cookie value, is stored. */
export async function establishClientSession(client: Client) {
  const current = await getClientSession()
  if (current && !current.legacy && current.client.id === client.id && current.client.token === client.token) return
  const db = await getDb()
  const jar = await cookies()
  const previous = jar.get(CLIENT_COOKIE)?.value
  const credential = issueClientCredential()
  await db.insert(clientSessions).values({
    digest: credentialDigest(credential), clientId: client.id, inviteDigest: inviteDigest(client.token),
    expiresAt: sql`now() + ${CLIENT_MAX_AGE} * interval '1 second'`,
  })
  if (isClientCredential(previous)) await db.delete(clientSessions).where(eq(clientSessions.digest, credentialDigest(previous)))
  await db.delete(clientSessions).where(lte(clientSessions.expiresAt, sql`now()`))
  jar.set(CLIENT_COOKIE, credential, { ...cookieOptions(), maxAge: CLIENT_MAX_AGE })
}

export async function clearClientSession() {
  const jar = await cookies()
  const value = jar.get(CLIENT_COOKIE)?.value
  if (isClientCredential(value)) {
    const db = await getDb()
    await db.delete(clientSessions).where(eq(clientSessions.digest, credentialDigest(value)))
  }
  jar.set(CLIENT_COOKIE, '', { ...cookieOptions(), maxAge: 0 })
}

/** New client API addresses contain a non-secret account ID, verified against the cookie.
 * Legacy invitation API addresses remain supported for cached older application bundles. */
export async function resolveClientApiToken(segment: string): Promise<string> {
  if (segment.startsWith(SESSION_CONTEXT_PREFIX)) {
    const id = segment.slice(SESSION_CONTEXT_PREFIX.length)
    if (isClientId(id)) {
      const session = await getClientSession()
      return session?.client.id === id ? session.client.token : ''
    }
  }
  return isInviteToken(segment) ? segment : ''
}

/** Existing email links and bookmarks establish a session and then discard the secret from the URL. */
export async function enterClientPanel(token: string, target: string) {
  const client = await getClientByToken(token)
  if (client) await establishClientSession(client)
  return new Response(null, {
    status: 303,
    headers: {
      Location: client ? target : '/panel?invite=invalid',
      'Cache-Control': 'private, no-store',
      'Referrer-Policy': 'no-referrer',
    },
  })
}
