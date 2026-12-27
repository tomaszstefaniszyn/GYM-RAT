import 'server-only'
import { cookies } from 'next/headers'
import { and, eq, gt, lte, sql } from 'drizzle-orm'
import { getClientByToken, getClientRow } from './data'
import { getDb } from './db'
import { clientSessions } from './schema'
import {
  CLIENT_COOKIE, CLIENT_MAX_AGE, SESSION_CONTEXT_PREFIX, credentialDigest,
  isClientCredential, isClientId, isInviteToken, storedInviteDigest,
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
    if (!client || client.removedAt || client.inviteDigest !== `h1.${session.inviteDigest}`) return null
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
  if (current && !current.legacy && current.client.id === client.id && current.client.inviteDigest === client.inviteDigest) return
  const db = await getDb()
  const jar = await cookies()
  const previous = jar.get(CLIENT_COOKIE)?.value
  const credential = issueClientCredential()
  await db.insert(clientSessions).values({
    digest: credentialDigest(credential), clientId: client.id, inviteDigest: client.inviteDigest.slice(3),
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

/** Both current and cached API addresses require the client's authenticated cookie.
 * A raw invitation can establish a session only through the dedicated entry flow. */
export async function resolveClientApiInviteDigest(segment: string): Promise<string> {
  const session = await getClientSession()
  if (!session) return ''
  if (segment.startsWith(SESSION_CONTEXT_PREFIX)) {
    const id = segment.slice(SESSION_CONTEXT_PREFIX.length)
    return isClientId(id) && session.client.id === id ? session.client.inviteDigest : ''
  }
  return isInviteToken(segment) && storedInviteDigest(segment) === session.client.inviteDigest
    ? session.client.inviteDigest : ''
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
