import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { sql } from 'drizzle-orm'
import { closeDb, getDb } from '../src/lib/db'
import { checkLoginLimit, LOGIN_IP_LIMIT, LOGIN_TOTAL_LIMIT, LOGIN_WINDOW_SECONDS } from '../src/lib/login-limit'
import { trainerLoginLimits } from '../src/lib/schema'

async function main() {
  // Always use a new isolated local database, never DATABASE_URL.
  delete process.env.DATABASE_URL
  process.env.NODE_ENV = 'test'
  process.env.SESSION_SECRET = randomBytes(32).toString('hex')
  const dir = await mkdtemp(join(tmpdir(), 'gymrat-login-limit-'))
  process.env.PGLITE_DIR = dir
  try {
    process.env.VERCEL = '1'
    const request = (ip: string) => new Request('https://example.invalid/login', { headers: { 'x-vercel-forwarded-for': ip } })
    const parallel = await Promise.all(Array.from({ length: LOGIN_IP_LIMIT + 8 }, () => checkLoginLimit(request('192.0.2.1'))))
    assert.equal(parallel.filter((retry) => retry === 0).length, LOGIN_IP_LIMIT, 'atomic per-IP counter')
    assert.ok(parallel.filter((retry) => retry > 0).every((retry) => retry <= LOGIN_WINDOW_SECONDS))
    const db = await getDb()
    await db.update(trainerLoginLimits).set({ expiresAt: sql`now() - interval '1 second'` })
    assert.equal(await checkLoginLimit(request('192.0.2.1')), 0, 'expired counter resets')
    await db.delete(trainerLoginLimits)
    for (let i = 1; i <= LOGIN_TOTAL_LIMIT; i++) {
      assert.equal(await checkLoginLimit(request(`198.51.100.${i}`)), 0, 'global allowance')
    }
    assert.ok(await checkLoginLimit(request('203.0.113.1')) > 0, 'global limit applies across IP addresses')
    const rows = await db.select().from(trainerLoginLimits)
    assert.ok(rows.every((row) => row.key === 'global-v1' || /^[a-f0-9]{64}$/.test(row.key)), 'no raw IP stored')
    await db.delete(trainerLoginLimits)
    delete process.env.VERCEL
    for (let i = 1; i <= LOGIN_IP_LIMIT; i++) assert.equal(await checkLoginLimit(request(`192.0.2.${i}`)), 0)
    assert.ok(await checkLoginLimit(request('192.0.2.254')) > 0, 'untrusted forwarded headers do not bypass the limit')
    console.log('LOGIN LIMIT OK')
  } finally {
    await closeDb()
    await rm(dir, { recursive: true, force: true })
  }
}
main().catch((error) => { console.error(error); process.exitCode = 1 })
