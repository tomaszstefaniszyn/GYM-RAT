import { requestTrainerLogin } from '@/lib/auth'
import { json, readBody, rejectCrossSite } from '@/lib/http'
import { MAX_TRAINER_PASSWORD_LENGTH } from '@/lib/trainer-security'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function POST(req: Request) {
  const blocked = rejectCrossSite(req)
  if (blocked) return blocked
  const body = await readBody<{ email?: unknown; password?: unknown }>(req)
  if (typeof body?.email !== 'string' || !body.email.trim() || body.email.length > 254) return json({ error: 'Podaj adres e-mail.' }, 400)
  if (typeof body.password !== 'string' || body.password.length === 0 || body.password.length > MAX_TRAINER_PASSWORD_LENGTH) return json({ error: 'Podaj hasło.' }, 400)
  const result = await requestTrainerLogin(body.email, body.password)
  if (!result.ok) {
    const status = result.error.startsWith('Podaj') ? 400 : result.error.startsWith('Logowanie') ? 503 : 401
    return json({ error: result.error }, status)
  }
  return json({ ok: true })
}
