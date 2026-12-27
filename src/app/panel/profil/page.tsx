import { redirect } from 'next/navigation'
import { ProfileForm } from '@/components/profile-form'
import { getClientSession } from '@/lib/client-session'
import { getProfileByInviteDigest } from '@/lib/data'

export const dynamic = 'force-dynamic'

export default async function ClientProfilePage() {
  const session = await getClientSession()
  if (!session) redirect('/panel')
  const profile = await getProfileByInviteDigest(session.client.inviteDigest)
  if (!profile) redirect('/panel')
  const apiBase = `/api/client/session-${session.client.id}`
  return (
    <main className="shell has-dock">
      <ProfileForm initial={profile} backHref="/panel" saveUrl={`${apiBase}/profile`} avatarUrl={`${apiBase}/avatar`} lockPass clientLogout />
    </main>
  )
}
