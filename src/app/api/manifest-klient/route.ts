export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const icons = [
  { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
  { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
  { src: '/icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
]

export async function GET() {
  return new Response(
    JSON.stringify({
      id: '/panel',
      name: 'GYM RAT',
      short_name: 'GYM RAT',
      description: 'Twój plan treningowy GYM RAT',
      lang: 'pl',
      start_url: '/panel',
      scope: '/',
      display: 'standalone',
      background_color: '#f6f4ef',
      theme_color: '#f6f4ef',
      icons,
    }),
    {
      headers: {
        'Content-Type': 'application/manifest+json',
        'Cache-Control': 'no-store',
      },
    },
  )
}
