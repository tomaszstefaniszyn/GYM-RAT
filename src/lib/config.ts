import 'server-only'

export function trainerAllowlist() {
  const raw = process.env.TRAINER_EMAILS
  const source = raw?.split(',') ?? []
  return source.map((email) => email.trim().toLowerCase()).filter(Boolean)
}

export function isAllowedTrainerEmail(email: string) {
  return trainerAllowlist().includes(email.trim().toLowerCase())
}

export function sessionSecret() {
  return process.env.SESSION_SECRET?.trim() || null
}

/** Never build a private invitation URL from request-controlled host headers. */
export function appBaseUrl() {
  const configured = process.env.APP_URL?.trim()
  if (!configured && process.env.NODE_ENV !== 'production') return 'http://localhost:3000'
  if (!configured) return null
  try {
    const url = new URL(configured)
    if (url.username || url.password || url.search || url.hash || url.pathname !== '/') return null
    const local = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)
    if (url.protocol !== 'https:' && !(process.env.NODE_ENV !== 'production' && local && url.protocol === 'http:')) return null
    return url.origin
  } catch {
    return null
  }
}

export function supabaseStorageConfig() {
  const url = process.env.SUPABASE_URL?.trim().replace(/\/$/, '')
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()
  if (!url || !key) return null
  const bucket = process.env.SUPABASE_BUCKET?.trim() || 'avatars'
  return { url, key, bucket }
}
