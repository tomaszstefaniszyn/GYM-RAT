import 'server-only'
import { and, eq, gt, lte, sql } from 'drizzle-orm'
import { getDb } from './db'
import { trainerSessions } from './schema'
import { isTrainerCredential, issueTrainerCredential, trainerSessionDigest, TRAINER_MAX_AGE, type TrainerPayload } from './trainer-security'

export async function issueStoredTrainerSession(email: string, key: Buffer, previous?: string) {
  const credential = issueTrainerCredential()
  const db = await getDb()
  await db.transaction(async (tx) => {
    await tx.insert(trainerSessions).values({
      digest: trainerSessionDigest(credential, key),
      email,
      expiresAt: sql`now() + ${TRAINER_MAX_AGE} * interval '1 second'`,
    })
    if (isTrainerCredential(previous)) {
      await tx.delete(trainerSessions).where(eq(trainerSessions.digest, trainerSessionDigest(previous, key)))
    }
    await tx.delete(trainerSessions).where(lte(trainerSessions.expiresAt, sql`now()`))
  })
  return credential
}

export async function readStoredTrainerSession(credential: unknown, key: Buffer | null, isAllowed: (email: string) => boolean): Promise<TrainerPayload | null> {
  if (!key || !isTrainerCredential(credential)) return null
  const db = await getDb()
  const [session] = await db.select({ email: trainerSessions.email, expiresAt: trainerSessions.expiresAt })
    .from(trainerSessions).where(and(eq(trainerSessions.digest, trainerSessionDigest(credential, key)), gt(trainerSessions.expiresAt, sql`now()`)))
  if (!session || !isAllowed(session.email)) return null
  return { email: session.email, exp: Math.floor(session.expiresAt.getTime() / 1000) }
}

export async function revokeStoredTrainerSession(credential: unknown, key: Buffer | null) {
  // A previous signing key cannot authenticate any session under the new key.
  if (!key || !isTrainerCredential(credential)) return
  const db = await getDb()
  await db.delete(trainerSessions).where(eq(trainerSessions.digest, trainerSessionDigest(credential, key)))
}
