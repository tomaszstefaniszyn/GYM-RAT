import { mkdirSync, writeFileSync } from 'node:fs'
import { issueInviteToken, storedInviteDigest } from '../src/lib/client-security'
import { closeDb, getDb } from '../src/lib/db'
import { blocks, clients, exercises, workouts } from '../src/lib/schema'

/** Synthetic fixtures for the local UI only. Never seed a remote database. */
async function main() {
  if (process.env.DATABASE_URL?.trim() || process.env.NODE_ENV === 'production') {
    throw new Error('Dane demonstracyjne można wstawić wyłącznie do lokalnej bazy PGlite.')
  }
  const base = new URL(process.env.APP_URL || 'http://localhost:3000')
  if (!['localhost', '127.0.0.1', '[::1]'].includes(base.hostname)) {
    throw new Error('Do danych demonstracyjnych ustaw lokalny APP_URL.')
  }
  const db = await getDb()
  await db.transaction(async (tx) => {
    await tx.delete(clients)
    const links: Record<string, string> = {}
    for (let i = 1; i <= 5; i++) {
      const token = issueInviteToken()
      const id = crypto.randomUUID()
      const key = `demo${i}`
      await tx.insert(clients).values({
        id, name: `Klient testowy ${i}`, email: `${key}@example.invalid`,
        inviteDigest: storedInviteDigest(token), position: i - 1,
      })
      links[key] = `${base.origin}/c/${token}`
      for (let j = 0; j < (i % 3) + 1; j++) {
        const workoutId = crypto.randomUUID(), blockId = crypto.randomUUID()
        await tx.insert(workouts).values({id: workoutId, clientId: id, name: `Trening ${String.fromCharCode(65 + j)}`, position: j})
        await tx.insert(blocks).values({id: blockId, workoutId, name: 'Blok demonstracyjny', position: 0})
        await tx.insert(exercises).values({id: crypto.randomUUID(), workoutId, blockId, cwiczenie: 'Ćwiczenie przykładowe', serie: '', reps: '', done: false, position: 0})
      }
    }
    mkdirSync('data', { recursive: true })
    writeFileSync('data/demo-links.json', JSON.stringify(links, null, 2), {mode: 0o600})
  })
  console.log('[gym-rat] Zapisano anonimowe dane demo. Linki: data/demo-links.json')
}

main().catch((error) => { console.error(error); process.exitCode = 1 }).finally(closeDb)
