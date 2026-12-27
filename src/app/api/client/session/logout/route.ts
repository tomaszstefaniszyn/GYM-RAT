import { clearClientSession, getClientSession } from '@/lib/client-session'
import { json, readBody, rejectCrossSite } from '@/lib/http'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function POST(req: Request) {
  const blocked = rejectCrossSite(req)
  if (blocked) return blocked
  const body = await readBody<{ clientId?: unknown }>(req)
  const session = await getClientSession()
  if (!session || body?.clientId !== session.client.id) return json({ error: 'Brak dostępu.' }, 403)
  await clearClientSession()
  return json({ ok: true })
}
