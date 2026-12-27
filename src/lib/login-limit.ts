import 'server-only'
import { createHmac } from 'node:crypto'
import { isIP } from 'node:net'
import { lt, sql } from 'drizzle-orm'
import { sessionSecret } from './config'
import { getDb, type Database } from './db'
import { trainerLoginLimits } from './schema'

export const LOGIN_WINDOW_SECONDS = 15 * 60
export const LOGIN_IP_LIMIT = 12
export const LOGIN_TOTAL_LIMIT = 100

function keyFor(req: Request, secret: string) {
  // Vercel sets this header at its trusted edge. Outside Vercel, never trust
  // a caller-supplied forwarding header; use a shared fallback bucket.
  const forwarded = process.env.VERCEL === '1' ? req.headers.get('x-vercel-forwarded-for')?.trim() : undefined
  const ip = forwarded && isIP(forwarded) ? forwarded : 'unknown'
  return createHmac('sha256', secret).update('gymrat-login-ip-v1\0').update(ip).digest('hex')
}

async function consume(db: Database, key: string, limit: number) {
  const expiresAt = sql`now() + ${LOGIN_WINDOW_SECONDS} * interval '1 second'`
  const [row] = await db.insert(trainerLoginLimits)
    .values({ key, attempts: 1, expiresAt })
    .onConflictDoUpdate({
      target: trainerLoginLimits.key,
      set: {
        attempts: sql`CASE WHEN ${trainerLoginLimits.expiresAt} <= now() THEN 1 ELSE LEAST(${trainerLoginLimits.attempts} + 1, ${limit + 1}) END`,
        expiresAt: sql`CASE WHEN ${trainerLoginLimits.expiresAt} <= now() THEN ${expiresAt} ELSE ${trainerLoginLimits.expiresAt} END`,
      },
    })
    .returning({ attempts: trainerLoginLimits.attempts, expiresAt: trainerLoginLimits.expiresAt })
  if (!row) throw new Error('Missing login limit result')
  return row.attempts > limit ? Math.max(1, Math.min(LOGIN_WINDOW_SECONDS, Math.ceil((row.expiresAt.getTime() - Date.now()) / 1000))) : 0
}

/** Atomic database counters are shared by all serverless instances. */
export async function checkLoginLimit(req: Request) {
  const secret = sessionSecret()
  if (!secret || secret.length < 32) throw new Error('Login limit unavailable')
  const db = await getDb()
  const retryIp = await consume(db, keyFor(req, secret), LOGIN_IP_LIMIT)
  if (retryIp) return retryIp
  const retryTotal = await consume(db, 'global-v1', LOGIN_TOTAL_LIMIT)
  // Remove expired counters so the table does not grow indefinitely.
  await db.delete(trainerLoginLimits).where(lt(trainerLoginLimits.expiresAt, sql`now() - interval '1 day'`))
  return retryTotal
}
