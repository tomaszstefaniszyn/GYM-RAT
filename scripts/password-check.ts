import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { credentialDigest, inviteDigest, inviteMatchesDigest, isClientCredential, isInviteToken, issueClientCredential } from '../src/lib/client-security.ts'
import { appBaseUrl, trainerAllowlist } from '../src/lib/config.ts'
import sharp from 'sharp'
import { decodeDataImage, fileResponse, readFormImage } from '../src/lib/image-payload.ts'
import { passwordMatches, trainerSessionKey, issueTrainerCredential, isTrainerCredential, trainerSessionDigest } from '../src/lib/trainer-security.ts'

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
assert.equal(passwordMatches(password, undefined), false, 'missing password must fail closed')
assert.equal(passwordMatches('', ''), false)
assert.equal(passwordMatches('short', 'short'), false)
assert.equal(passwordMatches(password + ' ', password), false)
assert.equal(passwordMatches(password, password), true)
assert.equal(trainerSessionKey('too short', password), null)
assert.equal(trainerSessionKey(secret, undefined), null)
const key = trainerSessionKey(secret, password)!
assert.ok(key)
const token = issueTrainerCredential()
assert.ok(isTrainerCredential(token))
assert.ok(!isTrainerCredential(clientCredential), 'client and trainer credentials are distinct')
assert.ok(!isTrainerCredential(token + '.extra'))
assert.ok(!isTrainerCredential('invalid.token'))
assert.notEqual(token, issueTrainerCredential())
assert.match(trainerSessionDigest(token, key), /^[a-f0-9]{64}$/)
assert.notEqual(trainerSessionDigest(token, key), trainerSessionDigest(token, trainerSessionKey(secret, password + 'new')!), 'password rotation')
assert.notEqual(trainerSessionDigest(token, key), trainerSessionDigest(token, trainerSessionKey(secret + 'new', password)!), 'secret rotation')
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
