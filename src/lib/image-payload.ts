import 'server-only'
import sharp from 'sharp'
import { isAllowedImage, sniffMime } from './avatar-storage'
import { json } from './http'

export const MAX_IMAGE_BYTES = 2_500_000
const MAX_FORM_IMAGE_BYTES = 5 * 1024 * 1024
const MAX_INPUT_PIXELS = 16_000_000
const MAX_DIMENSION = 6000
const MAX_FRAMES = 100

/** Decode and normalize the actual image; never trust a filename or Content-Type. */
async function normalizeImage(bytes: Buffer, maxBytes: number) {
  if (!bytes.length || bytes.length > maxBytes) return false as const
  const mime = sniffMime(bytes)
  if (!mime) return false as const
  try {
    const image = sharp(bytes, { animated: true, failOn: 'warning', limitInputPixels: MAX_INPUT_PIXELS })
    const metadata = await image.metadata()
    const frames = metadata.pages ?? 1
    const width = metadata.width ?? 0
    const height = metadata.pageHeight ?? metadata.height ?? 0
    if (!width || !height || width > MAX_DIMENSION || height > MAX_DIMENSION ||
        frames > MAX_FRAMES || width * height * frames > MAX_INPUT_PIXELS) return false as const
    // Re-encode pixels without the original metadata or appended payloads.
    switch (mime) {
      case 'image/jpeg': image.autoOrient().jpeg({ quality: 92 }); break
      case 'image/png': image.png(); break
      case 'image/webp': image.webp({ quality: 92 }); break
      case 'image/gif': image.gif(); break
      default: return false as const
    }
    const normalized = await image.toBuffer()
    if (!normalized.length || normalized.length > maxBytes || sniffMime(normalized) !== mime) return false as const
    return { bytes: normalized, mime }
  } catch {
    return false as const
  }
}

export async function decodeDataImage(image: unknown) {
  if (image === undefined) return undefined
  if (image === null) return null
  if (!image || typeof image !== 'object') return false as const
  const data = (image as { data?: unknown }).data
  if (typeof data !== 'string' || data.length > Math.ceil(MAX_IMAGE_BYTES / 3) * 4 ||
      data.length % 4 !== 0 || !/^[A-Za-z0-9+/]+={0,2}$/.test(data)) return false as const
  const bytes = Buffer.from(data, 'base64')
  if (bytes.toString('base64') !== data) return false as const
  return normalizeImage(bytes, MAX_IMAGE_BYTES)
}

export async function readFormImage(req: Request) {
  const form = await req.formData().catch(() => null)
  const file = form?.get('file')
  if (!(file instanceof Blob)) return json({ error: 'Wybierz zdjęcie.' }, 400)
  if (file.size <= 0 || file.size > MAX_FORM_IMAGE_BYTES) return json({ error: 'Zdjęcie musi mieć mniej niż 5 MB.' }, 400)
  const bytes = Buffer.from(await file.arrayBuffer())
  const image = await normalizeImage(bytes, MAX_FORM_IMAGE_BYTES)
  if (!image) return json({ error: 'Wybierz prawidłowy plik JPG, PNG, WEBP lub GIF o dozwolonych wymiarach.' }, 400)
  return image
}

/** All server-served images require authorization, including versioned URLs. */
export function fileResponse(file: { bytes: Buffer; mime: string }, req?: Request) {
  void req
  if (!isAllowedImage(file.mime)) return json({ error: 'Brak zdjęcia.' }, 404)
  return new Response(new Uint8Array(file.bytes), {
    headers: {
      'Content-Type': file.mime.toLowerCase(),
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy': "default-src 'none'; sandbox",
    },
  })
}
