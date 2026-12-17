import { expect, test, type Page } from '@playwright/test'
import {
  installBrowserPushMock,
  MockPushWorker,
} from './helpers/pushMocks'

interface GoalSpaceTestApi {
  getPromptCount: () => number
  getSubscribeCount: () => number
  getUnsubscribeCount: () => number
  getCurrentEndpoint: () => string | null
}

async function openSettings(page: Page): Promise<void> {
  await page.goto('/?section=settings')
  await expect(
    page.getByRole('heading', { name: /Background Web Push/i }),
  ).toBeVisible()
}

async function waitForActiveServiceWorker(page: Page): Promise<{
  scope: string
  activeState: string | null
}> {
  return page.evaluate(async () => {
    const reg = await navigator.serviceWorker.ready
    const active = reg.active
    if (active && active.state !== 'activated') {
      await new Promise<void>((resolve, reject) => {
        const timer = window.setTimeout(() => {
          active.removeEventListener('statechange', onStateChange)
          reject(
            new Error(
              `Timed out waiting for Service Worker activation (state=${active.state})`,
            ),
          )
        }, 5_000)
        const onStateChange = () => {
          if (active.state === 'activated') {
            window.clearTimeout(timer)
            active.removeEventListener('statechange', onStateChange)
            resolve()
          }
        }
        active.addEventListener('statechange', onStateChange)
        if (active.state === 'activated') {
          window.clearTimeout(timer)
          active.removeEventListener('statechange', onStateChange)
          resolve()
        }
      })
    }
    return {
      scope: new URL(reg.scope).pathname,
      activeState: reg.active?.state ?? null,
    }
  })
}

async function readTestApi(page: Page): Promise<GoalSpaceTestApi & {
  promptCount: number
  subscribeCount: number
  unsubscribeCount: number
  currentEndpoint: string | null
}> {
  return page.evaluate(() => {
    const api = (window as unknown as { __goalspaceTest: GoalSpaceTestApi })
      .__goalspaceTest
    return {
      ...api,
      promptCount: api.getPromptCount(),
      subscribeCount: api.getSubscribeCount(),
      unsubscribeCount: api.getUnsubscribeCount(),
      currentEndpoint: api.getCurrentEndpoint(),
    }
  })
}

test.describe('GoalSpace Web Push (Focused Playwright Suite)', () => {
  test('1. Application loads successfully', async ({ context, page }) => {
    const worker = new MockPushWorker()
    await worker.attach(context)

    const pageErrors: string[] = []
    page.on('pageerror', (err) => pageErrors.push(err.message))

    await page.goto('/')
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
/*    await expect(
      page.getByRole('complementary', { name: 'Primary navigation' }),
    ).toBeVisible()
    await expect(page.getByRole('navigation')).toBeVisible()*/
    await expect(
      page.getByRole('button', { name: 'Settings' }),
    ).toBeVisible()
    await expect(
      page.getByRole('button', { name: 'Reminders' }),
    ).toBeVisible()
    expect(pageErrors).toEqual([])
  })

test('2. Service Worker registers and becomes active', async ({
  context,
  page,
}) => {
  const worker = new MockPushWorker()
  await worker.attach(context)

  await page.goto('/')

  const sw = await page.evaluate(async () => {
    const reg = await navigator.serviceWorker.ready
    const active = reg.active

    if (!active) {
      throw new Error('Service Worker has no active worker')
    }

    if (active.state !== 'activated') {
      await new Promise<void>((resolve, reject) => {
        const timer = window.setTimeout(() => {
          reject(new Error(`Activation timeout: ${active.state}`))
        }, 15000)

        const checkState = () => {
          if (active.state === 'activated') {
            clearTimeout(timer)
            active.removeEventListener('statechange', checkState)
            resolve()
          } else if (active.state === 'redundant') {
            clearTimeout(timer)
            active.removeEventListener('statechange', checkState)
            reject(new Error('Service Worker became redundant'))
          }
        }

        active.addEventListener('statechange', checkState)
        checkState()
      })
    }

    return {
      scope: new URL(reg.scope).pathname,
      activeState: active.state,
    }
  })

  expect(sw.scope).toBe('/')
  expect(sw.activeState).toBe('activated')
})

  test('3. Notification permission denied state displays correctly', async ({
    context,
    page,
  }) => {
    const worker = new MockPushWorker()
    await worker.attach(context)
    await installBrowserPushMock(context, {
      initialPermission: 'default',
      promptOutcome: 'denied',
    })

    await openSettings(page)
    await waitForActiveServiceWorker(page)

    await page.getByRole('button', { name: 'Enable background push' }).click()

    await expect(page.locator('.settings-pill').last()).toHaveText(
      'Permission Blocked',
    )
    await expect(page.locator('.settings-error')).toContainText(
      'Notification permission is blocked in browser site settings.',
    )

    // Navigate via Sidebar without reloading so denied permission state stays intact
    await page.getByRole('button', { name: 'Reminders' }).click()
    await expect(page.locator('.notification-push-pill')).toHaveText(
      'Permission blocked',
    )
    await expect(page.locator('.notification-push-error')).toContainText(
      'Notification permission is blocked in browser site settings.',
    )

    const stats = await readTestApi(page)
    expect(stats.promptCount).toBe(1)
    expect(worker.subscriptions.size).toBe(0)
  })

  test('4. HTTP 404 triggers subscription recovery', async ({
    context,
    page,
  }) => {
    const worker = new MockPushWorker()
    await worker.attach(context)
    await installBrowserPushMock(context, {
      initialPermission: 'default',
      promptOutcome: 'granted',
    })

    await openSettings(page)
    await waitForActiveServiceWorker(page)
    await page.getByRole('button', { name: 'Enable background push' }).click()
    await expect(page.locator('.settings-pill').last()).toHaveText('Subscribed')

    const originalEndpoint = (await readTestApi(page)).currentEndpoint
    expect(originalEndpoint).toBeTruthy()

    // Remove D1 subscription record so /api/push/test responds HTTP 404
    worker.clearSubscriptions()
    await page.getByRole('button', { name: 'Send test push' }).click()

    await expect(page.locator('.settings-status')).toContainText(
      'Restored server push subscription and sent test notification (HTTP 201)',
    )
    await expect(page.locator('.settings-pill').last()).toHaveText('Subscribed')

    const after = await readTestApi(page)
    expect(after.currentEndpoint).toBe(originalEndpoint)
    expect(after.unsubscribeCount).toBe(0)
    expect(after.subscribeCount).toBe(1)
    expect(worker.subscriptions.size).toBe(1)
  })

  test('5. HTTP 500 does not reset subscription state', async ({
    context,
    page,
  }) => {
    const worker = new MockPushWorker()
    await worker.attach(context)
    await installBrowserPushMock(context, {
      initialPermission: 'default',
      promptOutcome: 'granted',
    })

    await openSettings(page)
    await waitForActiveServiceWorker(page)
    await page.getByRole('button', { name: 'Enable background push' }).click()
    await expect(page.locator('.settings-pill').last()).toHaveText('Subscribed')

    const subscribeRequestsBefore = worker.requests.filter(
      (r) => r.path === '/api/push/subscribe',
    ).length

    worker.statusOverride = 500
    worker.testStatusOverride = 500

    await page.evaluate(() => {
      window.dispatchEvent(new Event('focus'))
    })
    await page.getByRole('button', { name: 'Send test push' }).click()

    await expect(page.locator('.settings-error')).toContainText(
      'Simulated test push HTTP 500',
    )
    await expect(page.locator('.settings-pill').last()).toHaveText('Subscribed')

    const stats = await readTestApi(page)
    expect(stats.unsubscribeCount).toBe(0)
    expect(stats.currentEndpoint).toBeTruthy()
    const subscribeRequestsAfter = worker.requests.filter(
      (r) => r.path === '/api/push/subscribe',
    ).length
    expect(subscribeRequestsAfter).toBe(subscribeRequestsBefore)
  })
})
