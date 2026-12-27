import { resolveClientApiInviteDigest } from '@/lib/client-session'
import { getClientHome } from '@/lib/data'
import { json } from '@/lib/http'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(_req: Request, ctx: { params: Promise<{ token: string }> }) {
  const { token: access } = await ctx.params
  const digest = await resolveClientApiInviteDigest(access)
  const home = await getClientHome(digest)
  if (!home) return json({ error: 'Nie znaleziono planu.' }, 404)
  return json(home)
}
