import type { WebPushSubscriptionInput } from './types'

const TEXT_ENCODER = new TextEncoder()

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const copy = new Uint8Array(bytes.byteLength)
  copy.set(bytes)
  return copy.buffer
}

export function base64UrlEncode(bytes: Uint8Array): string {
  let binary = ''
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i])
  }
  return btoa(binary)
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '')
}

export function base64UrlDecode(input: string): Uint8Array {
  const normalized = input.replace(/-/g, '+').replace(/_/g, '/')
  const padLength = (4 - (normalized.length % 4)) % 4
  const padded = normalized + '='.repeat(padLength)
  const binary = atob(padded)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i)
  }
  return bytes
}

function concatBytes(...chunks: Uint8Array[]): Uint8Array {
  const total = chunks.reduce((sum, c) => sum + c.length, 0)
  const out = new Uint8Array(total)
  let offset = 0
  for (const chunk of chunks) {
    out.set(chunk, offset)
    offset += chunk.length
  }
  return out
}

export async function sha256Hex(value: string): Promise<string> {
  const digest = await crypto.subtle.digest(
    'SHA-256',
    toArrayBuffer(TEXT_ENCODER.encode(value)),
  )
  const bytes = new Uint8Array(digest)
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
}

/**
 * Generates an RFC 8292 VAPID ES256 JWT using standard WebCrypto ECDSA P-256.
 */
export async function createVapidJwt(
  audience: string,
  subject: string,
  publicKeyB64: string,
  privateKeyB64: string,
  expUnixSeconds?: number,
): Promise<string> {
  const pubBytes = base64UrlDecode(publicKeyB64)
  const privBytes = base64UrlDecode(privateKeyB64)

  if (pubBytes.length !== 65 || pubBytes[0] !== 0x04) {
    throw new Error('Invalid VAPID public key format (expected uncompressed P-256).')
  }
  if (privBytes.length !== 32) {
    throw new Error('Invalid VAPID private key format (expected 32-byte P-256 scalar).')
  }

  const x = base64UrlEncode(pubBytes.slice(1, 33))
  const y = base64UrlEncode(pubBytes.slice(33, 65))
  const d = base64UrlEncode(privBytes)

  const signingKey = await crypto.subtle.importKey(
    'jwk',
    { kty: 'EC', crv: 'P-256', x, y, d },
    { name: 'ECDSA', namedCurve: 'P-256' },
    false,
    ['sign'],
  )

  const headerB64 = base64UrlEncode(
    TEXT_ENCODER.encode(JSON.stringify({ typ: 'JWT', alg: 'ES256' })),
  )
  const exp = expUnixSeconds ?? Math.floor(Date.now() / 1000) + 12 * 3600
  const payloadB64 = base64UrlEncode(
    TEXT_ENCODER.encode(JSON.stringify({ aud: audience, exp, sub: subject })),
  )
  const unsignedToken = `${headerB64}.${payloadB64}`

  const signatureBuffer = await crypto.subtle.sign(
    { name: 'ECDSA', hash: 'SHA-256' },
    signingKey,
    toArrayBuffer(TEXT_ENCODER.encode(unsignedToken)),
  )
  const signatureB64 = base64UrlEncode(new Uint8Array(signatureBuffer))
  return `${unsignedToken}.${signatureB64}`
}

/**
 * Encrypts a UTF-8 notification payload per RFC 8291 (aes128gcm content encoding).
 */
export async function encryptWebPushPayload(
  plaintext: string,
  p256dhB64: string,
  authB64: string,
): Promise<Uint8Array> {
  const uaPublicBytes = base64UrlDecode(p256dhB64)
  const authSecretBytes = base64UrlDecode(authB64)

  if (uaPublicBytes.length !== 65 || uaPublicBytes[0] !== 0x04) {
    throw new Error('Invalid subscription p256dh key.')
  }
  if (authSecretBytes.length !== 16) {
    throw new Error('Invalid subscription auth secret.')
  }

  const uaPublicKey = await crypto.subtle.importKey(
    'raw',
    toArrayBuffer(uaPublicBytes),
    { name: 'ECDH', namedCurve: 'P-256' },
    false,
    [],
  )

  const asKeyPair = (await crypto.subtle.generateKey(
    { name: 'ECDH', namedCurve: 'P-256' },
    true,
    ['deriveBits'],
  )) as CryptoKeyPair

  const asPublicRaw = new Uint8Array(
    await crypto.subtle.exportKey('raw', asKeyPair.publicKey),
  )

  const sharedSecretBits = await crypto.subtle.deriveBits(
    { name: 'ECDH', public: uaPublicKey },
    asKeyPair.privateKey,
    256,
  )

  const sharedSecretKey = await crypto.subtle.importKey(
    'raw',
    sharedSecretBits,
    'HKDF',
    false,
    ['deriveBits'],
  )

  const keyInfo = concatBytes(
    TEXT_ENCODER.encode('WebPush: info\u0000'),
    uaPublicBytes,
    asPublicRaw,
  )

  const ikmBits = await crypto.subtle.deriveBits(
    {
      name: 'HKDF',
      hash: 'SHA-256',
      salt: toArrayBuffer(authSecretBytes),
      info: toArrayBuffer(keyInfo),
    },
    sharedSecretKey,
    256,
  )

  const ikmKey = await crypto.subtle.importKey('raw', ikmBits, 'HKDF', false, [
    'deriveBits',
  ])

  const salt = crypto.getRandomValues(new Uint8Array(16))
  const cekBits = await crypto.subtle.deriveBits(
    {
      name: 'HKDF',
      hash: 'SHA-256',
      salt: toArrayBuffer(salt),
      info: toArrayBuffer(TEXT_ENCODER.encode('Content-Encoding: aes128gcm\u0000')),
    },
    ikmKey,
    128,
  )

  const nonceBits = await crypto.subtle.deriveBits(
    {
      name: 'HKDF',
      hash: 'SHA-256',
      salt: toArrayBuffer(salt),
      info: toArrayBuffer(TEXT_ENCODER.encode('Content-Encoding: nonce\u0000')),
    },
    ikmKey,
    96,
  )

  const aesKey = await crypto.subtle.importKey(
    'raw',
    cekBits,
    { name: 'AES-GCM' },
    false,
    ['encrypt'],
  )

  const paddedPlaintext = concatBytes(
    TEXT_ENCODER.encode(plaintext),
    new Uint8Array([0x02]),
  )

  const ciphertextBuffer = await crypto.subtle.encrypt(
    {
      name: 'AES-GCM',
      iv: nonceBits,
      tagLength: 128,
    },
    aesKey,
    toArrayBuffer(paddedPlaintext),
  )

  const header = new Uint8Array(16 + 4 + 1 + asPublicRaw.length)
  header.set(salt, 0)
  const view = new DataView(header.buffer)
  view.setUint32(16, 4096, false)
  header[20] = asPublicRaw.length
  header.set(asPublicRaw, 21)

  return concatBytes(header, new Uint8Array(ciphertextBuffer))
}

export interface VapidConfig {
  publicKey: string
  privateKey: string
  subject: string
}

export interface WebPushSendResult {
  ok: boolean
  status: number
  gone: boolean
  errorText?: string
}

export interface WebPushSendOptions {
  ttlSeconds?: number
  urgency?: 'very-low' | 'low' | 'normal' | 'high'
}

export async function sendWebPushNotification(
  subscription: WebPushSubscriptionInput,
  payload: unknown,
  vapid: VapidConfig,
  options: WebPushSendOptions = {},
): Promise<WebPushSendResult> {
  const endpointUrl = new URL(subscription.endpoint)
  const audience = endpointUrl.origin
  const jwt = await createVapidJwt(
    audience,
    vapid.subject,
    vapid.publicKey,
    vapid.privateKey,
  )
  const encryptedBody = await encryptWebPushPayload(
    JSON.stringify(payload),
    subscription.keys.p256dh,
    subscription.keys.auth,
  )

  const ttlSeconds =
    typeof options.ttlSeconds === 'number' && Number.isFinite(options.ttlSeconds)
      ? Math.max(0, Math.min(2_419_200, Math.round(options.ttlSeconds)))
      : 86_400
  const urgency = options.urgency ?? 'high'

  const response = await fetch(subscription.endpoint, {
    method: 'POST',
    headers: {
      Authorization: `vapid t=${jwt}, k=${vapid.publicKey}`,
      'Content-Encoding': 'aes128gcm',
      'Content-Type': 'application/octet-stream',
      TTL: String(ttlSeconds),
      Urgency: urgency,
    },
    body: toArrayBuffer(encryptedBody),
  })

  if (response.ok) {
    return { ok: true, status: response.status, gone: false }
  }

  let errorText: string
  try {
    errorText = await response.text()
  } catch {
    errorText = response.statusText
  }

  return {
    ok: false,
    status: response.status,
    gone: response.status === 404 || response.status === 410,
    errorText: errorText.slice(0, 300),
  }
}
