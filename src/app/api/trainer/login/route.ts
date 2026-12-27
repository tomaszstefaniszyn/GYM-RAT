import { requestTrainerLogin } from '@/lib/auth'
import { json, readBody, rejectCrossSite } from '@/lib/http'
import { checkLoginLimit } from '@/lib/login-limit'
import { MAX_TRAINER_PASSWORD_LENGTH } from '@/lib/trainer-security'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function POST(req: Request) {
  const blocked = rejectCrossSite(req)
  if (blocked) return blocked
  const body = await readBody<{ email?: unknown; password?: unknown }>(req)
  if (typeof body?.email !== 'string' || !body.email.trim() || body.email.length > 254) return json({ error: 'Podaj adres e-mail.' }, 400)
  if (typeof body.password !== 'string' || body.password.length === 0 || body.password.length > MAX_TRAINER_PASSWORD_LENGTH) return json({ error: 'Podaj hasło.' }, 400)
  try {
    const retryAfter = await checkLoginLimit(req)
    if (retryAfter) {
      const response = json({ error: 'Zbyt wiele prób logowania. Spróbuj ponownie później.' }, 429)
      response.headers.set('Retry-After', String(retryAfter))
      return response
    }
  } catch {
    return json({ error: 'Logowanie jest chwilowo niedostępne.' }, 503)
  }
  const result = await requestTrainerLogin(body.email, body.password)
  if (!result.ok) {
    const status = result.error.startsWith('Podaj') ? 400 : result.error.startsWith('Logowanie') ? 503 : 401
    return json({ error: result.error }, status)
  }
  return json({ ok: true })
}
