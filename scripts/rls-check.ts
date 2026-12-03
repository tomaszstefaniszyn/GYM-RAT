import { PGlite } from '@electric-sql/pglite'
import { lockPublicAccess } from '../src/lib/lock-public'
import { schemaSql } from '../src/lib/schema'

function fail(message: string): never {
  console.error('FAIL:', message)
  process.exit(1)
}

async function main() {
const client = await PGlite.create()
const statements = schemaSql
  .split(';')
  .map((statement) => statement.trim())
  .filter(Boolean)
for (const statement of statements) await client.exec(statement)

await client.exec('CREATE ROLE anon NOLOGIN')
await client.exec('CREATE ROLE authenticated NOLOGIN')
await client.exec('GRANT ALL ON ALL TABLES IN SCHEMA public TO anon, authenticated')

await lockPublicAccess(async (statement) => {
  const result = await client.query<Record<string, unknown>>(statement)
  return result.rows ?? []
})

const flags = await client.query<{ tablename: string; relrowsecurity: boolean }>(
  `SELECT c.relname AS tablename, c.relrowsecurity
   FROM pg_class c
   JOIN pg_namespace n ON n.oid = c.relnamespace
   WHERE n.nspname = 'public' AND c.relkind = 'r'`,
)
const expected = ['clients', 'workouts', 'blocks', 'exercises', 'library_exercises']
for (const name of expected) {
  const row = flags.rows.find((item) => item.tablename === name)
  if (!row?.relrowsecurity) fail(`RLS wyłączone na ${name}`)
}

const grants = await client.query<{ privilege_type: string }>(
  `SELECT privilege_type FROM information_schema.role_table_grants
   WHERE table_schema = 'public' AND table_name = 'clients' AND grantee IN ('anon', 'authenticated')`,
)
if (grants.rows.length > 0) fail(`anon/authenticated nadal mają prawa do clients: ${JSON.stringify(grants.rows)}`)

await client.exec('GRANT anon TO CURRENT_USER')
await client.exec('SET ROLE anon')
let denied = false
try {
  await client.query('SELECT id FROM clients')
} catch (error) {
  denied = /permission denied|brak uprawnień/i.test(String(error))
}
await client.exec('RESET ROLE')
if (!denied) fail('rola anon odczytała clients')

await lockPublicAccess(async (statement) => {
  const result = await client.query<Record<string, unknown>>(statement)
  return result.rows ?? []
})
console.log('RLS OK')
await client.close()
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
