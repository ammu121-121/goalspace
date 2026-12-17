import crypto from 'node:crypto'
import type { BrowserContext } from '@playwright/test'

export const MOCK_VAPID_PUBLIC_KEY =
  'BGUeWg4RBHrUUME6Sjok3JzhhPHUrHdO-VaC2VepGTD9O210ldHaPiKOSMxgpmaS9gPS1_kUWryOR32CngA_8oA'

export interface WorkerRequestRecord {
  path: string
  method: string
  body: Record<string, unknown> | null
}

export interface StoredDeviceRecord {
  deviceId: string
  deviceSecret: string
  endpoint: string
  p256dh: string
  auth: string
}

export class MockPushWorker {
  readonly requests: WorkerRequestRecord[] = []
  readonly subscriptions = new Map<string, StoredDeviceRecord>()
  readonly jobsByDevice = new Map<string, unknown[]>()
  statusOverride: number | null = null
  testStatusOverride: number | null = null
  subscribeStatusOverride: number | null = null
  syncStatusOverride: number | null = null
  vapidStatusOverride: number | null = null
  vapidPublicKey = MOCK_VAPID_PUBLIC_KEY

  clearSubscriptions(): void {
    this.subscriptions.clear()
  }

  seedSubscription(record: StoredDeviceRecord): void {
    this.subscriptions.set(record.deviceId, record)
  }

  async attach(context: BrowserContext): Promise<void> {
    await context.route('**/api/push/**', async (route) => {
      const request = route.request()
      const url = new URL(request.url())
      const path = url.pathname
      let body: Record<string, unknown> | null = null
      const rawBody = request.postData()
      if (rawBody) {
        try {
          body = JSON.parse(rawBody) as Record<string, unknown>
        } catch {
          body = null
        }
      }

      this.requests.push({ path, method: request.method(), body })

      const json = (payload: unknown, status = 200) =>
        route.fulfill({
          status,
          contentType: 'application/json',
          headers: {
            'Access-Control-Allow-Origin': '*',
          },
          body: JSON.stringify(payload),
        })

      if (request.method() === 'OPTIONS') {
        await route.fulfill({
          status: 204,
          headers: {
            'Access-Control-Allow-Origin': '*',
            'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
            'Access-Control-Allow-Headers': 'Content-Type, X-Device-Secret',
          },
        })
        return
      }

      if (path === '/api/push/vapid-public-key') {
        if (this.vapidStatusOverride !== null) {
          await json(
            { error: 'Simulated VAPID key error' },
            this.vapidStatusOverride,
          )
          return
        }
        await json({ publicKey: this.vapidPublicKey }, 200)
        return
      }

      const deviceId = typeof body?.deviceId === 'string' ? body.deviceId : ''
      const deviceSecret =
        typeof body?.deviceSecret === 'string' ? body.deviceSecret : ''

      if (path === '/api/push/subscribe') {
        if (this.subscribeStatusOverride !== null) {
          await json(
            { error: `Simulated subscribe HTTP ${this.subscribeStatusOverride}` },
            this.subscribeStatusOverride,
          )
          return
        }
        const sub = body?.subscription as
          | { endpoint?: string; keys?: { p256dh?: string; auth?: string } }
          | undefined
        if (!sub?.endpoint || !sub.keys?.p256dh || !sub.keys?.auth) {
          await json({ error: 'Invalid subscription payload' }, 400)
          return
        }
        this.subscriptions.set(deviceId, {
          deviceId,
          deviceSecret,
          endpoint: sub.endpoint,
          p256dh: sub.keys.p256dh,
          auth: sub.keys.auth,
        })
        await json({ ok: true, subscribedAt: new Date().toISOString() }, 200)
        return
      }

      if (path === '/api/push/unsubscribe') {
        this.subscriptions.delete(deviceId)
        this.jobsByDevice.delete(deviceId)
        await json({ ok: true }, 200)
        return
      }

      if (path === '/api/push/sync') {
        if (this.syncStatusOverride !== null) {
          await json(
            { error: `Simulated sync HTTP ${this.syncStatusOverride}` },
            this.syncStatusOverride,
          )
          return
        }
        if (!this.subscriptions.has(deviceId)) {
          await json({ error: 'Device is not subscribed to Web Push yet.' }, 404)
          return
        }
        const jobs = Array.isArray(body?.jobs) ? body.jobs : []
        this.jobsByDevice.set(deviceId, jobs)
        await json({ ok: true, queuedCount: jobs.length }, 200)
        return
      }

      if (path === '/api/push/status') {
        if (this.statusOverride !== null) {
          await json(
            { error: `Simulated status HTTP ${this.statusOverride}` },
            this.statusOverride,
          )
          return
        }
        const sub = this.subscriptions.get(deviceId)
        if (!sub) {
          await json({ subscribed: false, queuedJobs: 0, receipts: [] }, 200)
          return
        }
        const endpointHash = crypto
          .createHash('sha256')
          .update(sub.endpoint)
          .digest('hex')
        const queuedJobs = (this.jobsByDevice.get(deviceId) || []).length
        await json(
          {
            subscribed: true,
            endpointHash,
            updatedAt: new Date().toISOString(),
            queuedJobs,
            receipts: [],
            cycleState: null,
          },
          200,
        )
        return
      }

      if (path === '/api/push/test') {
        if (this.testStatusOverride !== null) {
          const code = this.testStatusOverride
          if (code === 410) {
            this.subscriptions.delete(deviceId)
            this.jobsByDevice.delete(deviceId)
            await json(
              {
                ok: false,
                status: 410,
                error:
                  'This browser push subscription expired (410 Gone). Re-enable Background Push on this device.',
              },
              410,
            )
            return
          }
          await json(
            { ok: false, status: code, error: `Simulated test push HTTP ${code}` },
            code,
          )
          return
        }
        if (!this.subscriptions.has(deviceId)) {
          await json({ error: 'Device is not subscribed to Web Push yet.' }, 404)
          return
        }
        await json(
          { ok: true, status: 201, sentAt: new Date().toISOString() },
          200,
        )
        return
      }

      await json({ error: 'Not found' }, 404)
    })
  }
}

export interface BrowserPushMockOptions {
  initialPermission?: NotificationPermission
  promptOutcome?: 'granted' | 'denied' | 'default'
  initialEndpoint?: string | null
  deferSwActivation?: boolean
}

export async function installBrowserPushMock(
  context: BrowserContext,
  options: BrowserPushMockOptions = {},
): Promise<void> {
  await context.addInitScript(
    (cfg: BrowserPushMockOptions) => {
      let permission: NotificationPermission = cfg.initialPermission ?? 'default'
      const promptOutcome: NotificationPermission = cfg.promptOutcome ?? 'granted'
      let promptCount = 0
      let subscribeCount = 0
      let unsubscribeCount = 0
      let endpointCounter = cfg.initialEndpoint ? 1 : 0
      let currentEndpoint: string | null = cfg.initialEndpoint ?? null
      let currentAppKey: ArrayBuffer | null = null

      function makeSubscription(
        endpoint: string,
        applicationServerKey: ArrayBuffer | null,
      ) {
        return {
          endpoint,
          expirationTime: null,
          options: {
            userVisibleOnly: true,
            applicationServerKey,
          },
          toJSON() {
            return {
              endpoint,
              keys: {
                p256dh:
                  'BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQtUbVlUls0VJXg7A8u-Ts1XbjhazAkj7I99e8QcYP7DkM',
                auth: 'tBHItJI5svbpez7KI4CCXg',
              },
            }
          },
          async unsubscribe() {
            unsubscribeCount += 1
            currentEndpoint = null
            currentAppKey = null
            return true
          },
        }
      }

      class MockNotification {
        static get permission(): NotificationPermission {
          return permission
        }
        static async requestPermission(): Promise<NotificationPermission> {
          promptCount += 1
          permission = promptOutcome
          return permission
        }
      }

      Object.defineProperty(window, 'Notification', {
        configurable: true,
        writable: true,
        value: MockNotification,
      })

      function createPushManager(regGetter: () => { active: unknown }) {
        return {
          async getSubscription() {
            if (!currentEndpoint) return null
            return makeSubscription(currentEndpoint, currentAppKey)
          },
          async subscribe(subOpts?: PushSubscriptionOptionsInit) {
            const reg = regGetter()
            if (!reg.active) {
              throw new DOMException(
                'Subscription failed - no active Service Worker',
                'AbortError',
              )
            }
            if (permission !== 'granted') {
              throw new DOMException(
                'Registration failed - permission denied',
                'NotAllowedError',
              )
            }
            subscribeCount += 1
            endpointCounter += 1
            currentEndpoint = `https://fcm.googleapis.com/fcm/send/mock-ep-${endpointCounter}`
            const rawKey = subOpts?.applicationServerKey
            if (rawKey instanceof ArrayBuffer) {
              currentAppKey = rawKey.slice(0)
            } else if (rawKey && ArrayBuffer.isView(rawKey)) {
              currentAppKey = rawKey.buffer.slice(
                rawKey.byteOffset,
                rawKey.byteOffset + rawKey.byteLength,
              )
            } else {
              currentAppKey = null
            }
            return makeSubscription(currentEndpoint, currentAppKey)
          },
        }
      }

      if (typeof ServiceWorkerRegistration !== 'undefined') {
        Object.defineProperty(ServiceWorkerRegistration.prototype, 'pushManager', {
          configurable: true,
          get() {
            const reg = this as ServiceWorkerRegistration
            return createPushManager(() => reg)
          },
        })
      }

      let activateSwFn: (() => void) | null = null
      let activeSwRegCreated = false

      if (cfg.deferSwActivation && 'serviceWorker' in navigator) {
        const eventTarget = new EventTarget()
        const installingReg = {
          scope: `${window.location.origin}/`,
          active: null as unknown,
          installing: { state: 'installing' },
          waiting: null as unknown,
          pushManager: createPushManager(() => installingReg),
        }
        const activeReg = {
          scope: `${window.location.origin}/`,
          active: { state: 'activated' } as unknown,
          installing: null as unknown,
          waiting: null as unknown,
          pushManager: createPushManager(() => activeReg),
        }

        const readyPromise = new Promise<typeof activeReg>((resolve) => {
          activateSwFn = () => {
            activeSwRegCreated = true
            resolve(activeReg)
          }
        })

        Object.defineProperty(navigator, 'serviceWorker', {
          configurable: true,
          value: {
            async register() {
              return activeSwRegCreated ? activeReg : installingReg
            },
            ready: readyPromise,
            addEventListener: eventTarget.addEventListener.bind(eventTarget),
            removeEventListener:
              eventTarget.removeEventListener.bind(eventTarget),
            dispatchEvent: eventTarget.dispatchEvent.bind(eventTarget),
          },
        })
      }

      ;(
        window as unknown as {
          __goalspaceTest: {
            setPermission: (next: NotificationPermission) => void
            activateServiceWorker: () => void
            getPromptCount: () => number
            getSubscribeCount: () => number
            getUnsubscribeCount: () => number
            getCurrentEndpoint: () => string | null
          }
        }
      ).__goalspaceTest = {
        setPermission(next: NotificationPermission) {
          permission = next
        },
        activateServiceWorker() {
          activateSwFn?.()
        },
        getPromptCount() {
          return promptCount
        },
        getSubscribeCount() {
          return subscribeCount
        },
        getUnsubscribeCount() {
          return unsubscribeCount
        },
        getCurrentEndpoint() {
          return currentEndpoint
        },
      }
    },
    options,
  )
}
