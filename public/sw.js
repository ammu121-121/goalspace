const APP_SHELL_CACHE = 'goalspace-app-shell-v1'
const PUSH_META_CACHE = 'goalspace-push-meta-v1'
const PUSH_META_URL = '/__goalspace_push_meta__.json'

const CORE_SHELL_URLS = [
  '/',
  '/index.html',
  '/manifest.webmanifest',
  '/favicon.svg',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/icon-maskable-512.png',
  '/icons/badge-72.png',
]

async function precacheAppShell() {
  const cache = await caches.open(APP_SHELL_CACHE)

  await Promise.all(
    CORE_SHELL_URLS.map((url) =>
      fetch(url, { cache: 'reload' })
        .then((res) => {
          if (res.ok) return cache.put(url, res)
          return undefined
        })
        .catch(() => undefined),
    ),
  )

  try {
    const htmlRes = await cache.match('/index.html')
    if (htmlRes) {
      const html = await htmlRes.text()
      const assetMatches = html.match(/\/assets\/[^"'\s>]+/g) || []
      const uniqueAssets = [...new Set(assetMatches)]
      await Promise.all(
        uniqueAssets.map((assetUrl) =>
          fetch(assetUrl, { cache: 'reload' })
            .then((res) => {
              if (res.ok) return cache.put(assetUrl, res)
              return undefined
            })
            .catch(() => undefined),
        ),
      )
    }
  } catch {
    // Ignore HTML parsing errors during precache
  }
}

self.addEventListener('install', (event) => {
  self.skipWaiting()
  event.waitUntil(precacheAppShell().catch(() => undefined))
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter(
              (k) =>
                k.startsWith('goalspace-app-shell-') && k !== APP_SHELL_CACHE,
            )
            .map((k) => caches.delete(k)),
        ),
      )
      .then(() => self.clients.claim()),
  )
})

self.addEventListener('fetch', (event) => {
  const { request } = event
  if (request.method !== 'GET') return

  const url = new URL(request.url)
  if (url.origin !== self.location.origin) return
  if (url.pathname === PUSH_META_URL) return
  if (
    url.pathname.startsWith('/@') ||
    url.pathname.startsWith('/src/') ||
    url.pathname.startsWith('/node_modules/')
  ) {
    return
  }

  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((res) => {
          if (res.ok && res.type === 'basic') {
            const copy = res.clone()
            void caches.open(APP_SHELL_CACHE).then((cache) => cache.put('/', copy))
          }
          return res
        })
        .catch(async () => {
          const cache = await caches.open(APP_SHELL_CACHE)
          return (
            (await cache.match('/')) ||
            (await cache.match('/index.html')) ||
            Response.error()
          )
        }),
    )
    return
  }

  if (url.pathname.startsWith('/assets/')) {
    event.respondWith(
      caches.open(APP_SHELL_CACHE).then(async (cache) => {
        const cached = await cache.match(request)
        if (cached) return cached
        const res = await fetch(request)
        if (res.ok && res.type === 'basic') {
          void cache.put(request, res.clone())
        }
        return res
      }),
    )
    return
  }

  event.respondWith(
    caches.open(APP_SHELL_CACHE).then(async (cache) => {
      const cached = await cache.match(request)
      try {
        const res = await fetch(request)
        if (res.ok && res.type === 'basic') {
          void cache.put(request, res.clone())
        }
        return res
      } catch {
        return cached || Response.error()
      }
    }),
  )
})

function parsePushPayload(event) {
  if (!event.data) {
    return {
      title: 'GoalSpace',
      body: 'You have an upcoming notification.',
      tag: 'goalspace-push',
      section: 'reminders',
    }
  }

  try {
    const parsed = event.data.json()
    return {
      title: typeof parsed.title === 'string' && parsed.title ? parsed.title : 'GoalSpace',
      body: typeof parsed.body === 'string' ? parsed.body : '',
      tag: typeof parsed.tag === 'string' && parsed.tag ? parsed.tag : 'goalspace-push',
      section: typeof parsed.section === 'string' && parsed.section ? parsed.section : 'reminders',
      itemId: typeof parsed.itemId === 'string' ? parsed.itemId : undefined,
      kind: typeof parsed.kind === 'string' ? parsed.kind : undefined,
      deliveredAt: typeof parsed.deliveredAt === 'string' ? parsed.deliveredAt : new Date().toISOString(),
    }
  } catch {
    return {
      title: 'GoalSpace',
      body: event.data.text(),
      tag: 'goalspace-push',
      section: 'reminders',
    }
  }
}

self.addEventListener('push', (event) => {
  const payload = parsePushPayload(event)
  const targetUrl = payload.section ? `/?section=${encodeURIComponent(payload.section)}` : '/'

  const showPromise = self.registration
    .showNotification(payload.title, {
      body: payload.body,
      tag: payload.tag,
      icon: '/icons/icon-192.png',
      badge: '/icons/badge-72.png',
      renotify: true,
      data: {
        url: targetUrl,
        section: payload.section,
        itemId: payload.itemId,
        kind: payload.kind,
      },
    })
    .then(() =>
      self.clients
        .matchAll({ type: 'window', includeUncontrolled: true })
        .then((clients) => {
          for (const client of clients) {
            client.postMessage({
              type: 'GOALSPACE_PUSH_RECEIVED',
              payload,
            })
          }
        }),
    )

  event.waitUntil(showPromise)
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const data = event.notification.data || {}
  const targetUrl = typeof data.url === 'string' && data.url ? data.url : '/'
  const section = typeof data.section === 'string' ? data.section : null

  event.waitUntil(
    self.clients
      .matchAll({ type: 'window', includeUncontrolled: true })
      .then((clients) => {
        for (const client of clients) {
          if ('focus' in client) {
            if (section) {
              client.postMessage({ type: 'GOALSPACE_NAVIGATE', section })
            }
            return client.focus()
          }
        }
        if (self.clients.openWindow) {
          return self.clients.openWindow(targetUrl)
        }
        return undefined
      }),
  )
})

function urlBase64ToUint8Array(base64Url) {
  const normalized = String(base64Url || '')
    .trim()
    .replace(/-/g, '+')
    .replace(/_/g, '/')
  const pad = (4 - (normalized.length % 4)) % 4
  const padded = normalized + '='.repeat(pad)
  const raw = atob(padded)
  const out = new Uint8Array(raw.length)
  for (let i = 0; i < raw.length; i += 1) {
    out[i] = raw.charCodeAt(i)
  }
  return out
}

self.addEventListener('pushsubscriptionchange', (event) => {
  event.waitUntil(
    (async () => {
      let meta = null
      let metaCache = null
      try {
        metaCache = await caches.open(PUSH_META_CACHE)
        const cached = await metaCache.match(PUSH_META_URL)
        if (cached) {
          meta = await cached.json()
        }
      } catch {
        meta = null
      }

      const appKey =
        (event.oldSubscription &&
          event.oldSubscription.options &&
          event.oldSubscription.options.applicationServerKey) ||
        (meta && typeof meta.vapidPublicKey === 'string' && meta.vapidPublicKey
          ? urlBase64ToUint8Array(meta.vapidPublicKey)
          : null)

      let nextSub = event.newSubscription || null
      if (!nextSub) {
        nextSub = await self.registration.pushManager.getSubscription()
      }
      if (!nextSub && appKey) {
        nextSub = await self.registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: appKey,
        })
      }
      if (!nextSub) return

      const subJson = nextSub.toJSON()
      let syncedOk = false

      // Directly update backend subscription even when all browser tabs/PWAs are closed
      if (meta && meta.apiBase && meta.deviceId && meta.deviceSecret) {
        try {
          const res = await fetch(`${meta.apiBase}/api/push/subscribe`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              deviceId: meta.deviceId,
              deviceSecret: meta.deviceSecret,
              subscription: subJson,
            }),
          })
          syncedOk = res.ok
        } catch {
          syncedOk = false
        }

        if (!syncedOk && metaCache) {
          try {
            await metaCache.put(
              PUSH_META_URL,
              new Response(
                JSON.stringify({ ...meta, pendingSubscriptionSync: true }),
                { headers: { 'Content-Type': 'application/json' } },
              ),
            )
          } catch {
            // Ignore cache write errors
          }
        }
      }

      const clients = await self.clients.matchAll({
        type: 'window',
        includeUncontrolled: true,
      })
      for (const client of clients) {
        client.postMessage({
          type: 'GOALSPACE_PUSH_SUBSCRIPTION_CHANGED',
          subscription: subJson,
        })
      }
    })().catch(() => undefined),
  )
})
