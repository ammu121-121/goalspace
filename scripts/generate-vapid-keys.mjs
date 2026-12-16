function toBase64Url(buffer) {
  return Buffer.from(buffer)
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '')
}

function fromBase64Url(str) {
  const norm = str.replace(/-/g, '+').replace(/_/g, '/')
  const pad = (4 - (norm.length % 4)) % 4
  return Buffer.from(norm + '='.repeat(pad), 'base64')
}

async function main() {
  const keyPair = await globalThis.crypto.subtle.generateKey(
    { name: 'ECDSA', namedCurve: 'P-256' },
    true,
    ['sign', 'verify'],
  )

  const publicRaw = await globalThis.crypto.subtle.exportKey(
    'raw',
    keyPair.publicKey,
  )
  const privateJwk = await globalThis.crypto.subtle.exportKey(
    'jwk',
    keyPair.privateKey,
  )

  if (!privateJwk.d) {
    throw new Error('Failed to export private key d scalar.')
  }

  const publicKey = toBase64Url(publicRaw)
  const privateKey = toBase64Url(fromBase64Url(privateJwk.d))

  console.log('\nGenerated GoalSpace VAPID Keys (P-256):\n')
  console.log(`VAPID_PUBLIC_KEY=${publicKey}`)
  console.log(`VAPID_PRIVATE_KEY=${privateKey}`)
  console.log('\nFrontend .env variable:')
  console.log(`VITE_VAPID_PUBLIC_KEY=${publicKey}\n`)
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
