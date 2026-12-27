import { notFound, redirect } from 'next/navigation'
import { WorkoutScreen } from '@/components/workout-screen'
import { getClientSession } from '@/lib/client-session'
import { isClientId } from '@/lib/client-security'
import { getWorkoutForToken } from '@/lib/data'

export const dynamic = 'force-dynamic'

export default async function ClientWorkoutPage({ params }: { params: Promise<{ workoutId: string }> }) {
  const { workoutId } = await params
  if (!isClientId(workoutId)) notFound()
  const session = await getClientSession()
  if (!session) redirect('/panel')
  const workout = await getWorkoutForToken(session.client.token, workoutId)
  if (!workout) notFound()
  const apiBase = `/api/client/session-${session.client.id}`
  return (
    <main className="shell">
      <WorkoutScreen mode="client" initial={workout} reloadUrl={`${apiBase}/workouts/${workout.id}`} backHref="/panel" toggleBase={`${apiBase}/exercises`} imageBase={`${apiBase}/exercises`} />
    </main>
  )
}
