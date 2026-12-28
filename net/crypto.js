const bytes = new TextEncoder()
const hex = (data) =>
  Array.from(new Uint8Array(data), (n) => n.toString(16).padStart(2, '0')).join('')
const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
const codeLength = 12
export const code = () =>
  Array.from(
    crypto.getRandomValues(new Uint8Array(codeLength)),
    (n) => alphabet[n % alphabet.length],
  ).join('')
export function parseCode(text) {
  if (typeof text !== 'string' || /[^a-zA-Z0-9\s-]/.test(text)) return ''
  return text.replace(/[\s-]/g, '').toUpperCase()
}
// Pre-update invitations remain valid in full for the lifetime of their rooms.
export const validCode = (text) =>
  typeof text === 'string' &&
  (text.length === codeLength || text.length === 16) &&
  [...text].every((ch) => alphabet.includes(ch))
export const token = () => hex(crypto.getRandomValues(new Uint8Array(16)))
const curve = { name: 'ECDH', namedCurve: 'P-256' }
export async function pair() {
  const k = await crypto.subtle.generateKey(curve, true, ['deriveBits'])
  return {
    priv: await crypto.subtle.exportKey('jwk', k.privateKey),
    pub: await crypto.subtle.exportKey('jwk', k.publicKey),
  }
}
export async function exchange(priv, pub, room, nonce) {
  const key = await crypto.subtle.importKey('jwk', priv, curve, false, ['deriveBits'])
  const peer = await crypto.subtle.importKey('jwk', pub, curve, false, [])
  const bits = await crypto.subtle.deriveBits({ name: 'ECDH', public: peer }, key, 256)
  const material = await crypto.subtle.importKey('raw', bits, 'HKDF', false, ['deriveBits'])
  return hex(
    await crypto.subtle.deriveBits(
      {
        name: 'HKDF',
        hash: 'SHA-256',
        salt: bytes.encode(room),
        info: bytes.encode('underhint:' + nonce),
      },
      material,
      256,
    ),
  )
}
export async function channel(secret) {
  const digest = new Uint8Array(
    await crypto.subtle.digest('SHA-512', bytes.encode('underhint|' + secret)),
  )
  const key = await crypto.subtle.importKey('raw', digest.slice(32), 'AES-GCM', false, [
    'encrypt',
    'decrypt',
  ])
  const prefix = 'uh-' + hex(digest.slice(0, 16)) + '-'
  const params = (path, iv) => ({
    name: 'AES-GCM',
    additionalData: bytes.encode(prefix + path),
    iv,
  })
  return {
    prefix,
    async seal(path, obj) {
      const iv = crypto.getRandomValues(new Uint8Array(12))
      const body = bytes.encode(JSON.stringify(obj))
      return new Uint8Array([
        ...iv,
        ...new Uint8Array(await crypto.subtle.encrypt(params(path, iv), key, body)),
      ])
    },
    async open(path, data) {
      const plain = await crypto.subtle.decrypt(
        params(path, data.slice(0, 12)),
        key,
        data.slice(12),
      )
      return JSON.parse(new TextDecoder().decode(plain))
    },
  }
}
