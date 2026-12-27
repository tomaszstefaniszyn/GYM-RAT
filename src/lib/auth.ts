import 'server-only'
import { cookies } from 'next/headers'
import { isAllowedTrainerEmail, sessionSecret } from './config'
import { trainerPasswordOk } from './password'
import { trainerSessionKey, TRAINER_MAX_AGE } from './trainer-security'
import { issueStoredTrainerSession, readStoredTrainerSession, revokeStoredTrainerSession } from './trainer-session-store'

export const TRAINER_COOKIE = 'gr_trainer'

function cookieBase() {
  return {
    httpOnly: true,
    sameSite: 'lax' as const,
    secure: process.env.NODE_ENV === 'production',
    path: '/',
  }
}

function currentTrainerKey() {
  return trainerSessionKey(sessionSecret(), process.env.TRAINER_PASSWORD)
}

async function createTrainerSession(email: string, key: Buffer) {
  const jar = await cookies()
  const credential = await issueStoredTrainerSession(email, key, jar.get(TRAINER_COOKIE)?.value)
  jar.set(TRAINER_COOKIE, credential, { ...cookieBase(), maxAge: TRAINER_MAX_AGE })
}

export async function clearTrainerSession() {
  const jar = await cookies()
  await revokeStoredTrainerSession(jar.get(TRAINER_COOKIE)?.value, currentTrainerKey())
  jar.set(TRAINER_COOKIE, '', { ...cookieBase(), maxAge: 0 })
}

export async function getTrainerSession() {
  const jar = await cookies()
  try {
    return await readStoredTrainerSession(jar.get(TRAINER_COOKIE)?.value, currentTrainerKey(), isAllowedTrainerEmail)
  } catch {
    // Fail closed on database failure. Never accept a cached/legacy bearer as a fallback.
    return null
  }
}

export const TRAINER_LOGIN_ERROR = 'Nieprawidłowy e-mail lub hasło.'

/** Trainer login: allowlisted email AND server-side password. */
export async function requestTrainerLogin(email: string, password: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const normalized = email.trim().toLowerCase()
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)) return { ok: false, error: 'Podaj prawidłowy adres e-mail.' }
  const key = currentTrainerKey()
  if (!key) return { ok: false, error: 'Logowanie jest chwilowo niedostępne.' }
  const passwordOk = trainerPasswordOk(password)
  const emailOk = isAllowedTrainerEmail(normalized)
  if (!passwordOk || !emailOk) return { ok: false, error: TRAINER_LOGIN_ERROR }
  try {
    await createTrainerSession(normalized, key)
  } catch {
    return { ok: false, error: 'Logowanie jest chwilowo niedostępne.' }
  }
  return { ok: true }
}
