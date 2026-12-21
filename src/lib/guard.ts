import 'server-only'
import { redirect } from 'next/navigation'
import { getTrainerSession } from './auth'
import { json } from './http'

export async function trainerGuard() {
  const session = await getTrainerSession()
  if (!session) return json({ error: 'Wymagane logowanie.' }, 401)
  return session
}

/** Check authorization before each server page queries private data, not only in the layout. */
export async function requireTrainerPage() {
  const session = await getTrainerSession()
  if (!session) redirect('/trener')
  return session
}
