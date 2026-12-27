import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { credentialDigest, inviteDigest, inviteMatchesDigest, isClientCredential, isInviteToken, issueClientCredential } from '../src/lib/client-security.ts'
import { createHmac } from 'node:crypto'
import { appBaseUrl, trainerAllowlist } from '../src/lib/config.ts'
import sharp from 'sharp'
import { decodeDataImage, fileResponse, readFormImage } from '../src/lib/image-payload.ts'
import { passwordMatches, trainerSigningKey, issueTrainerToken, verifyTrainerToken, TRAINER_MAX_AGE } from '../src/lib/trainer-security.ts'

const invite = randomBytes(32).toString('base64url')
const clientCredential = issueClientCredential()
assert.ok(isInviteToken(invite))
assert.ok(!isInviteToken('a'.repeat(129)))
assert.ok(!isInviteToken(clientCredential))
assert.ok(isClientCredential(clientCredential))
assert.ok(!isClientCredential(invite))
assert.notEqual(credentialDigest(clientCredential), clientCredential)
assert.notEqual(credentialDigest(clientCredential), credentialDigest(issueClientCredential()))
assert.equal(inviteMatchesDigest(invite, inviteDigest(invite)), true)
assert.equal(inviteMatchesDigest(invite + 'x', inviteDigest(invite)), false)
assert.equal(inviteMatchesDigest(invite, 'x'), false)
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
async function checkImages() {
  const fake = Buffer.from('<html>not an image</html>')
  const png = await sharp({ create: { width: 4, height: 4, channels: 3, background: '#ff0000' } }).png().toBuffer()
  const payload = (bytes: Buffer, mime = 'image/png') => ({ data: bytes.toString('base64'), mime })
  assert.equal(await decodeDataImage(payload(fake)), false, 'declared MIME is not trusted')
  assert.equal(await decodeDataImage(payload(png.subarray(0, 8))), false, 'truncated image is rejected')
  assert.equal(await decodeDataImage({ data: png.toString('base64') + '!', mime: 'image/png' }), false, 'invalid base64')
  assert.equal(await decodeDataImage(null), null)
  assert.equal(await decodeDataImage(undefined), undefined)
  const tooWide = await sharp({ create: { width: 6001, height: 1, channels: 3, background: '#ffffff' } }).png().toBuffer()
  assert.equal(await decodeDataImage(payload(tooWide)), false, 'oversize dimensions')
  for (const format of ['jpeg', 'png', 'webp', 'gif'] as const) {
    const bytes = await sharp(png).toFormat(format).toBuffer()
    const normalized = await decodeDataImage(payload(bytes, 'image/fake'))
    assert.ok(normalized, `valid ${format}`)
    assert.equal(normalized.mime, `image/${format}`, 'MIME comes from bytes')
    assert.equal((await sharp(normalized.bytes).metadata()).width, 4)
  }
  const withPayload = Buffer.concat([png, Buffer.from('TAIL_MARKER_TEST')])
  const stripped = await decodeDataImage(payload(withPayload))
  assert.ok(stripped === false || (stripped && !stripped.bytes.includes(Buffer.from('TAIL_MARKER_TEST'))), 'trailing data is not retained')
  const form = new FormData()
  form.set('file', new Blob([fake], { type: 'image/png' }), 'fake.png')
  const rejected = await readFormImage(new Request('https://example.invalid/', { method: 'POST', body: form }))
  assert.ok(rejected instanceof Response && rejected.status === 400, 'multipart MIME spoofing rejected')
  assert.equal(fileResponse({ bytes: fake, mime: 'text/html' }).status, 404, 'never serve active MIME')
}
checkImages().then(() => console.log('SECURITY OK')).catch((error) => { console.error(error); process.exitCode = 1 })
