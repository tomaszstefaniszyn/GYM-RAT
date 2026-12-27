import { establishClientSession, getClientSession } from '@/lib/client-session'
import { isInviteToken } from '@/lib/client-security'
import { getClientByToken } from '@/lib/data'
import { json, readBody, rejectCrossSite } from '@/lib/http'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function POST(req: Request) {
  const blocked = rejectCrossSite(req)
  if (blocked) return blocked
  const body = await readBody<{ token?: unknown }>(req)
  if (!body || typeof body !== 'object' || Array.isArray(body)) return json({ error: 'Brak dostępu.' }, 403)
  if (Object.hasOwn(body, 'token')) {
    if (!isInviteToken(body.token)) return json({ error: 'Brak dostępu.' }, 403)
    const client = await getClientByToken(body.token)
    if (!client) return json({ error: 'Brak dostępu.' }, 403)
    await establishClientSession(client)
  } else {
    const session = await getClientSession()
    if (!session) return json({ error: 'Brak dostępu.' }, 403)
    if (session.legacy) await establishClientSession(session.client)
  }
  return json({ ok: true })
}
