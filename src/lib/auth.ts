import 'server-only'
import { cookies } from 'next/headers'
import { isAllowedTrainerEmail, sessionSecret } from './config'
import { trainerPasswordOk } from './password'
import { issueTrainerToken, trainerSigningKey, verifyTrainerToken, TRAINER_MAX_AGE } from './trainer-security'

export const TRAINER_COOKIE = 'gr_trainer'
export const CLIENT_COOKIE = 'gr_client'
const CLIENT_MAX_AGE = 60 * 60 * 24 * 400

function cookieBase() {
  return {
    httpOnly: true,
    sameSite: 'lax' as const,
    secure: process.env.NODE_ENV === 'production',
    path: '/',
  }
}

function currentTrainerKey() {
  return trainerSigningKey(sessionSecret(), process.env.TRAINER_PASSWORD)
}

export function readTrainerToken(token: string | undefined | null) {
  return verifyTrainerToken(token, currentTrainerKey(), isAllowedTrainerEmail)
}

async function createTrainerSession(email: string, key: Buffer) {
  const jar = await cookies()
  jar.set(TRAINER_COOKIE, issueTrainerToken(email, key), { ...cookieBase(), maxAge: TRAINER_MAX_AGE })
}

export async function clearTrainerSession() {
  const jar = await cookies()
  jar.set(TRAINER_COOKIE, '', { ...cookieBase(), maxAge: 0 })
}

export async function getTrainerSession() {
  const jar = await cookies()
  return readTrainerToken(jar.get(TRAINER_COOKIE)?.value)
}

export const TRAINER_LOGIN_ERROR = 'Nieprawidłowy e-mail lub hasło.'

/**
 * Trainer login: allowlisted email AND server-side password.
 * Both checks run for a well-formed address so the error stays generic.
 */
export async function requestTrainerLogin(
  email: string,
  password: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const normalized = email.trim().toLowerCase()
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)) {
    return { ok: false, error: 'Podaj prawidłowy adres e-mail.' }
  }
  const key = currentTrainerKey()
  if (!key) return { ok: false, error: 'Logowanie jest chwilowo niedostępne.' }
  const passwordOk = trainerPasswordOk(password)
  const emailOk = isAllowedTrainerEmail(normalized)
  if (!passwordOk || !emailOk) return { ok: false, error: TRAINER_LOGIN_ERROR }
  await createTrainerSession(normalized, key)
  return { ok: true }
}

export async function setClientCookie(token: string) {
  const jar = await cookies()
  jar.set(CLIENT_COOKIE, token, { ...cookieBase(), maxAge: CLIENT_MAX_AGE })
}

export async function getClientTokenFromCookie() {
  const jar = await cookies()
  return jar.get(CLIENT_COOKIE)?.value ?? null
}
