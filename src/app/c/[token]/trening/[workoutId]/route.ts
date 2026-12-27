import { enterClientPanel } from '@/lib/client-session'
import { isClientId } from '@/lib/client-security'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(_req: Request, ctx: { params: Promise<{ token: string; workoutId: string }> }) {
  const { token, workoutId } = await ctx.params
  return enterClientPanel(token, isClientId(workoutId) ? `/panel/trening/${workoutId}` : '/panel')
}
