import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { PGlite } from '@electric-sql/pglite'
import { eq, sql } from 'drizzle-orm'
import { closeDb, getDb } from '../src/lib/db'
import { clientSessions, clients, schemaSql } from '../src/lib/schema'
import { credentialDigest, inviteDigest, issueClientCredential, issueInviteToken, storedInviteDigest } from '../src/lib/client-security'
import { createClient, getClientByToken, getClientHome, rotateClientInvite, getWorkoutForInviteDigest } from '../src/lib/data'

async function main() {
  delete process.env.DATABASE_URL
  process.env.NODE_ENV = 'test'
  const dir = await mkdtemp(join(tmpdir(), 'gymrat-client-invite-'))
  process.env.PGLITE_DIR = dir
  try {
    const old = await PGlite.create(dir)
    const id = crypto.randomUUID(), workoutId = crypto.randomUUID()
    const legacy = issueInviteToken(), credential = issueClientCredential()
    // Build the old physical v8 schema and insert a pre-existing, raw invitation.
    await old.exec(schemaSql)
    await old.query('INSERT INTO schema_version (id, version) VALUES (1, 8)')
    await old.query('INSERT INTO clients (id,name,email,token) VALUES ($1,$2,$3,$4)', [id, 'Migracja', 'legacy@example.invalid', legacy])
    await old.query('INSERT INTO workouts (id,client_id,name) VALUES ($1,$2,$3)', [workoutId,id,'Historia'])
    await old.query("INSERT INTO client_sessions (digest,client_id,invite_digest,expires_at) VALUES ($1,$2,$3,now() + interval '1 day')", [credentialDigest(credential),id,inviteDigest(legacy)])
    await old.close()

    const db = await getDb()
    const [row] = await db.select().from(clients).where(eq(clients.id,id))
    assert.equal(row!.inviteDigest, storedInviteDigest(legacy), 'old invite converted in place')
    assert.equal((await getClientByToken(legacy))?.id,id,'existing link still works')
    assert.equal(await getClientByToken(row!.inviteDigest),null,'stored digest cannot authenticate')
    assert.equal(await getClientByToken(inviteDigest(legacy)),null,'bare hash cannot authenticate')
    const [session] = await db.select().from(clientSessions).where(eq(clientSessions.clientId,id))
    assert.equal(`h1.${session!.inviteDigest}`, row!.inviteDigest, 'existing session remains linked')
    assert.equal((await getClientHome(row!.inviteDigest))?.workouts[0]?.id,workoutId,'training history retained')
    assert.equal((await getWorkoutForInviteDigest(row!.inviteDigest,workoutId))?.id,workoutId)
    await assert.rejects(db.insert(clients).values({id:crypto.randomUUID(), name:'Bad',email:'bad@example.invalid',inviteDigest:issueInviteToken()}), 'DB rejects plaintext')
    const r = await rotateClientInvite(id)
    assert.ok(r && r.token !== legacy)
    assert.equal(await getClientByToken(legacy),null)
    assert.equal((await db.select().from(clientSessions).where(eq(clientSessions.clientId,id))).length,0,'rotation deletes sessions')
    assert.equal((await getClientByToken(r!.token))?.id,id)
    assert.equal((await getClientHome(storedInviteDigest(r!.token)))?.workouts[0]?.id,workoutId)
    const created = await createClient({name:'Other',email:'other@example.invalid'})
    assert.ok('client' in created)
    if ('client' in created) {
      assert.equal(created.client.inviteDigest,storedInviteDigest(created.token))
      assert.equal(await getWorkoutForInviteDigest(created.client.inviteDigest,workoutId),null,'foreign account isolated')
    }
    const version = await db.execute(sql`select version from schema_version where id=1`)
    assert.equal(version.rows[0]?.version,9)
    console.log('CLIENT INVITE OK – migration 8→9, hash storage, existing links and sessions, rotation, ownership')
  } finally {
    await closeDb()
    await rm(dir,{recursive:true,force:true})
  }
}
main().catch(error => { console.error(error); process.exitCode = 1 })
