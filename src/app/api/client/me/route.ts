import { getClientSession } from '@/lib/client-session'
import { getClientHome } from '@/lib/data'
import { json } from '@/lib/http'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET() {
  const session = await getClientSession()
  if (!session) return json({ error: 'Brak dostępu.' }, 403)
  const home = await getClientHome(session.client.inviteDigest)
  if (!home) return json({ error: 'Brak dostępu.' }, 403)
  return json(home)
}
