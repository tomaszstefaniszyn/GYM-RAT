import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { createHmac } from 'node:crypto'
import { appBaseUrl, trainerAllowlist } from '../src/lib/config.ts'
import { fileResponse } from '../src/lib/image-payload.ts'
import { passwordMatches, trainerSigningKey, issueTrainerToken, verifyTrainerToken, TRAINER_MAX_AGE } from '../src/lib/trainer-security.ts'

const password = randomBytes(24).toString('hex')
const secret = randomBytes(32).toString('hex')
const email = 'trainer@example.invalid'
const allowed = (value: string) => value === email
const now = 1000000
assert.equal(passwordMatches(password, undefined), false, 'missing password must fail closed')
assert.equal(passwordMatches('', ''), false)
assert.equal(passwordMatches('short', 'short'), false)
assert.equal(passwordMatches(password + ' ', password), false)
assert.equal(passwordMatches(password, password), true)
assert.equal(trainerSigningKey('too short', password), null)
assert.equal(trainerSigningKey(secret, undefined), null)
const key = trainerSigningKey(secret, password)!
assert.ok(key)
const token = issueTrainerToken(email, key, now)
assert.deepEqual(verifyTrainerToken(token, key, allowed, now), { email, exp: now + TRAINER_MAX_AGE })
assert.equal(verifyTrainerToken(token, key, allowed, now + TRAINER_MAX_AGE), null, 'expired')
assert.equal(verifyTrainerToken(token, key, () => false, now), null, 'removed address')
assert.equal(verifyTrainerToken(token + '.extra', key, allowed, now), null)
assert.equal(verifyTrainerToken('invalid.token', key, allowed, now), null)
const tampered = token.slice(0, -1) + (token.endsWith('A') ? 'B' : 'A')
assert.equal(verifyTrainerToken(tampered, key, allowed, now), null)
assert.equal(verifyTrainerToken(token, trainerSigningKey(secret, password + 'new'), allowed, now), null, 'password rotation')
assert.equal(verifyTrainerToken(token, trainerSigningKey(secret + 'new', password), allowed, now), null, 'secret rotation')
assert.equal(verifyTrainerToken(token, null, allowed, now), null, 'missing key')
const legacyBody = Buffer.from(JSON.stringify({ email, exp: now + TRAINER_MAX_AGE })).toString('base64url')
const legacySig = createHmac('sha256', secret).update(legacyBody).digest('base64url')
assert.equal(verifyTrainerToken(`${legacyBody}.${legacySig}`, key, allowed, now), null, 'legacy cookie invalidated')
process.env.NODE_ENV = 'production'
delete process.env.APP_URL
assert.equal(appBaseUrl(), null, 'missing production canonical URL')
process.env.APP_URL = 'http://example.invalid'
assert.equal(appBaseUrl(), null, 'production requires HTTPS')
process.env.APP_URL = 'https://example.invalid/?access=abc'
assert.equal(appBaseUrl(), null, 'no parameters in canonical URL')
process.env.APP_URL = 'https://example.invalid/'
assert.equal(appBaseUrl(), 'https://example.invalid')
delete process.env.TRAINER_EMAILS
assert.deepEqual(trainerAllowlist(), [])
process.env.TRAINER_EMAILS = ' FIRST@EXAMPLE.INVALID , second@example.invalid '
assert.deepEqual(trainerAllowlist(), ['first@example.invalid', 'second@example.invalid'])
const photo = { bytes: Buffer.from([1, 2, 3]), mime: 'image/png' }
for (const req of [undefined, new Request('https://example.invalid/image?v=1')]) {
  const res = fileResponse(photo, req)
  assert.equal(res.headers.get('cache-control'), 'private, no-store', 'private image is never publicly cacheable')
  assert.equal(res.headers.get('etag'), null)
}
console.log('SECURITY OK')
