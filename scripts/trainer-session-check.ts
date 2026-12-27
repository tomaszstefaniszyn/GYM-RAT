import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { eq, sql } from 'drizzle-orm'
import { closeDb, getDb } from '../src/lib/db'
import { trainerSessions } from '../src/lib/schema'
import { trainerSessionKey, trainerSessionDigest, issueTrainerCredential, TRAINER_MAX_AGE } from '../src/lib/trainer-security'
import { issueStoredTrainerSession, readStoredTrainerSession, revokeStoredTrainerSession } from '../src/lib/trainer-session-store'

async function main() {
  // Never connect this test to a real project database.
  delete process.env.DATABASE_URL
  process.env.NODE_ENV = 'test'
  const dir = await mkdtemp(join(tmpdir(), 'gymrat-trainer-session-'))
  process.env.PGLITE_DIR = dir
  try {
    const secret = randomBytes(32).toString('hex')
    const password = randomBytes(32).toString('hex')
    const email = 'trainer@example.invalid'
    const key = trainerSessionKey(secret, password)!
    const allowed = (value: string) => value === email
    const first = await issueStoredTrainerSession(email, key)
    const second = await issueStoredTrainerSession(email, key)
    const read = await readStoredTrainerSession(first, key, allowed)
    assert.equal(read?.email, email)
    assert.ok(read!.exp > Math.floor(Date.now() / 1000) && read!.exp <= Math.floor(Date.now() / 1000) + TRAINER_MAX_AGE)
    assert.equal(await readStoredTrainerSession(first, key, () => false), null, 'removed address cannot authenticate')
    assert.equal(await readStoredTrainerSession(first, trainerSessionKey(secret, password + 'rotated'), allowed), null, 'password rotation')
    assert.equal(await readStoredTrainerSession(first, trainerSessionKey(secret + 'rotated', password), allowed), null, 'secret rotation')
    assert.equal(await readStoredTrainerSession(first, null, allowed), null)
    assert.equal(await readStoredTrainerSession(issueTrainerCredential(), key, allowed), null, 'unknown credential')
    assert.equal(await readStoredTrainerSession('legacy.signed', key, allowed), null, 'old signed cookies are rejected')
    const db = await getDb()
    const rows = await db.select().from(trainerSessions)
    assert.ok(rows.every((row) => /^[a-f0-9]{64}$/.test(row.digest) && row.digest !== first && row.digest !== second), 'store only keyed digests')
    const replacement = await issueStoredTrainerSession(email, key, first)
    assert.equal(await readStoredTrainerSession(first, key, allowed), null, 'relogin rotates prior cookie')
    assert.ok(await readStoredTrainerSession(replacement, key, allowed))
    assert.ok(await readStoredTrainerSession(second, key, allowed), 'other device still works')
    await revokeStoredTrainerSession(replacement, key)
    assert.equal(await readStoredTrainerSession(replacement, key, allowed), null, 'logout invalidates replay')
    await db.update(trainerSessions).set({ expiresAt: sql`now() - interval '1 second'` }).where(eq(trainerSessions.digest, trainerSessionDigest(second, key)))
    assert.equal(await readStoredTrainerSession(second, key, allowed), null, 'server-side expiry')
    console.log('TRAINER SESSION OK')
  } finally {
    await closeDb()
    await rm(dir, { recursive: true, force: true })
  }
}
main().catch((error) => { console.error(error); process.exitCode = 1 })
