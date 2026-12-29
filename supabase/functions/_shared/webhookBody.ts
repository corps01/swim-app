const encoder = new TextEncoder()

/** Read a bounded raw body. Signatures cover the exact bytes. */
export async function rawBody(req: Request, limit = 262144): Promise<string | null> {
  if (!req.body) return null
  const reader = req.body.getReader(), decoder = new TextDecoder('utf-8', { fatal: true })
  let size = 0, raw = ''
  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) return raw + decoder.decode()
      size += value.length
      if (size > limit) return null
      raw += decoder.decode(value, { stream: true })
    }
  } catch { return null }
}
async function hmac(key: string, text: string) {
  const imported = await crypto.subtle.importKey('raw', encoder.encode(key), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  return new Uint8Array(await crypto.subtle.sign('HMAC', imported, encoder.encode(text)))
}
function same(a: string, b: string) {
  if (a.length !== b.length) return false
  let difference = 0
  for (let i = 0; i < a.length; i++) difference |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return difference === 0
}
export async function validStripeSignature(header: string, raw: string, key: string, now = Date.now()) {
  const parts = header.split(',').map(part => part.trim().split('='))
  const time = parts.find(([name]) => name === 't')?.[1] ?? ''
  if (!/^\d+$/.test(time) || Math.abs(now / 1000 - Number(time)) > 300) return false
  const expected = Array.from(await hmac(key, time + '.' + raw), byte => byte.toString(16).padStart(2, '0')).join('')
  return parts.some(([name, value]) => name === 'v1' && same(value ?? '', expected))
}
export async function validSquareSignature(header: string, raw: string, key: string, url: string) {
  return same(header, btoa(String.fromCharCode(...await hmac(key, url + raw))))
}
