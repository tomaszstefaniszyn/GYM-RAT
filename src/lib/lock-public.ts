type SqlRow = Record<string, unknown>

/**
 * Closes the public schema to the Supabase Data API roles.
 * The database owner (the role in DATABASE_URL) bypasses row level security
 * and is not revoked. Storage lives in another schema and is left alone.
 * Safe to run on every startup, including where anon/authenticated do not exist.
 */
export async function lockPublicAccess(unsafe: (statement: string) => Promise<SqlRow[]>) {
  const tables = await unsafe(`SELECT tablename FROM pg_tables WHERE schemaname = 'public'`)
  for (const row of tables) {
    const name = String(row.tablename ?? '')
    if (!/^[a-z_][a-z0-9_]*$/.test(name)) continue
    await unsafe(`ALTER TABLE public.${name} ENABLE ROW LEVEL SECURITY`)
  }

  // PUBLIC is an implicit role; revoking only anon/authenticated is insufficient
  // if a grant is inherited from PUBLIC (notably default routine EXECUTE).
  await unsafe('REVOKE ALL ON ALL TABLES IN SCHEMA public FROM PUBLIC')
  await unsafe('REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM PUBLIC')
  await unsafe('REVOKE ALL ON ALL ROUTINES IN SCHEMA public FROM PUBLIC')
  await unsafe('ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON TABLES FROM PUBLIC')
  await unsafe('ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON SEQUENCES FROM PUBLIC')
  // Do not change global defaults in auth/storage/other schemas. PostgreSQL's
  // global default EXECUTE must be revoked explicitly from any new public routine.
  await unsafe('ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON ROUTINES FROM PUBLIC')

  const roles = await unsafe(`SELECT rolname FROM pg_roles WHERE rolname IN ('anon', 'authenticated')`)
  for (const row of roles) {
    const role = String(row.rolname ?? '')
    if (role !== 'anon' && role !== 'authenticated') continue
    await unsafe(`REVOKE ALL ON ALL TABLES IN SCHEMA public FROM ${role}`)
    await unsafe(`REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM ${role}`)
    await unsafe(`REVOKE ALL ON ALL ROUTINES IN SCHEMA public FROM ${role}`)
    await unsafe(`ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON TABLES FROM ${role}`)
    await unsafe(`ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON SEQUENCES FROM ${role}`)
    await unsafe(`ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON ROUTINES FROM ${role}`)
  }
}
