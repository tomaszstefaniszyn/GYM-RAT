import { ClientHome, InvalidLink, OpenInvite } from '@/components/client-home'
import { getClientSession } from '@/lib/client-session'
import { getClientHome } from '@/lib/data'

export const dynamic = 'force-dynamic'

export default async function PanelPage({ searchParams }: { searchParams: Promise<{ invite?: string }> }) {
  if ((await searchParams).invite === 'invalid') return <main className="shell"><InvalidLink /></main>
  const session = await getClientSession()
  const home = session ? await getClientHome(session.client.inviteDigest) : null
  return (
    <main className="shell">
      {session && home ? <ClientHome apiBase={`/api/client/session-${session.client.id}`} initial={home} /> : <OpenInvite />}
    </main>
  )
}
