import type { Goal } from '../types/goal'
import type { Reminder } from '../types/reminder'
import type { Task } from '../types/task'
import type {
  Affirmation,
  AffirmationSettings,
  DailyAffirmationSchedule,
} from '../types/vision'
import {
  getActiveDailyCycleAffirmations,
  isAffirmationDateOverride,
  isAffirmationSlotNotifiable,
  normalizeAffirmationInterval,
} from './affirmation'
import { formatReminderDateTime, parseLocalDateTime } from './date'
import { isTaskCompleted } from './tasks'

export const PUSH_DEVICE_STORAGE_KEY = 'goalspace-push-device'
export const PUSH_API_URL_OVERRIDE_KEY = 'goalspace-push-api-url'
export const PUSH_SYNC_PENDING_STORAGE_KEY = 'goalspace-push-sync-pending'
export const DEFAULT_PRODUCTION_PUSH_API_URL =
  'https://goalspace-push-worker.goalspace-notifications-ammu.workers.dev'
const PUSH_META_CACHE = 'goalspace-push-meta-v1'
const PUSH_META_URL = '/__goalspace_push_meta__.json'

export function loadPendingPushSyncFlag(): boolean {
  if (typeof window === 'undefined') return false
  try {
    return window.localStorage.getItem(PUSH_SYNC_PENDING_STORAGE_KEY) === '1'
  } catch {
    return false
  }
}

export function savePendingPushSyncFlag(pending: boolean): void {
  if (typeof window === 'undefined') return
  try {
    if (pending) {
      window.localStorage.setItem(PUSH_SYNC_PENDING_STORAGE_KEY, '1')
    } else {
      window.localStorage.removeItem(PUSH_SYNC_PENDING_STORAGE_KEY)
    }
  } catch {
    // Ignore storage quota errors
  }
}

export async function computeEndpointSha256Hex(
  endpoint: string,
): Promise<string | null> {
  if (typeof crypto === 'undefined' || !crypto.subtle) return null
  try {
    const encoded = new TextEncoder().encode(endpoint)
    const digest = await crypto.subtle.digest('SHA-256', encoded)
    return Array.from(new Uint8Array(digest), (b) =>
      b.toString(16).padStart(2, '0'),
    ).join('')
  } catch {
    return null
  }
}

export async function hasPendingSwSubscriptionSync(): Promise<boolean> {
  if (typeof window === 'undefined' || !('caches' in window)) return false
  try {
    const cache = await window.caches.open(PUSH_META_CACHE)
    const cached = await cache.match(PUSH_META_URL)
    if (!cached) return false
    const parsed = (await cached.json()) as {
      pendingSubscriptionSync?: boolean
    }
    return Boolean(parsed.pendingSubscriptionSync)
  } catch {
    return false
  }
}

export async function persistPushMetaForServiceWorker(
  apiBase: string,
  identity: PushDeviceIdentity,
  vapidPublicKey?: string,
  pendingSubscriptionSync?: boolean,
): Promise<void> {
  if (typeof window === 'undefined' || !('caches' in window) || !apiBase) {
    return
  }
  try {
    const cache = await window.caches.open(PUSH_META_CACHE)
    const existing = await cache.match(PUSH_META_URL)
    const prev = existing
      ? ((await existing.json().catch(() => null)) as {
          vapidPublicKey?: string
          pendingSubscriptionSync?: boolean
        } | null)
      : null

    let resolvedKey = vapidPublicKey?.trim() || ''
    if (!resolvedKey) {
      const envKey =
        typeof import.meta.env.VITE_VAPID_PUBLIC_KEY === 'string'
          ? import.meta.env.VITE_VAPID_PUBLIC_KEY.trim()
          : ''
      if (envKey) {
        resolvedKey = envKey
      } else if (typeof prev?.vapidPublicKey === 'string') {
        resolvedKey = prev.vapidPublicKey
      }
      if (!resolvedKey) {
        try {
          resolvedKey = await resolveVapidPublicKey(apiBase)
        } catch {
          // Offline or backend unavailable — still persist apiBase and device identity below
        }
      }
    }

    const nextPendingSync =
      pendingSubscriptionSync !== undefined
        ? pendingSubscriptionSync
        : Boolean(prev?.pendingSubscriptionSync)

    await cache.put(
      PUSH_META_URL,
      new Response(
        JSON.stringify({
          apiBase,
          deviceId: identity.deviceId,
          deviceSecret: identity.deviceSecret,
          ...(resolvedKey ? { vapidPublicKey: resolvedKey } : {}),
          pendingSubscriptionSync: nextPendingSync,
        }),
        { headers: { 'Content-Type': 'application/json' } },
      ),
    )
  } catch {
    // Ignore Cache API unavailable errors
  }
}

export interface PushDeviceIdentity {
  deviceId: string
  deviceSecret: string
}

export interface PushJobPayload {
  jobId: string
  kind: 'reminder' | 'affirmation'
  itemId: string
  title: string
  body: string
  tag: string
  section: string
  triggerAtMs: number
  expiresAtMs: number
}

export interface PushReceipt {
  receipt_id: string
  device_id: string
  kind: string
  item_id: string
  delivered_at: string
  status: string
}

export interface PushStatusResponse {
  subscribed: boolean
  endpointHash?: string
  updatedAt?: string
  queuedJobs: number
  receipts: PushReceipt[]
  cycleState?: {
    cycleIndex: number
    lastScheduledDate: string
  } | null
}

export interface AffirmationCycleConfigPayload {
  notificationsEnabled: boolean
  affirmationsPaused: boolean
  windowStart: string
  windowEnd: string
  intervalMinutes: number
  timezone: string
  timezoneOffsetMinutes: number
  activeAffirmations: { id: string; text: string }[]
  dateOverrides: {
    id: string
    text: string
    scheduledDate: string
    notifyTime: string
  }[]
  cycleIndex: number
  lastScheduledDate: string
}

export function normalizePushApiUrl(raw: unknown): string {
  return typeof raw === 'string' ? raw.trim().replace(/\/+$/, '') : ''
}

export function resolvePushApiBaseUrl({
  envUrl,
  isProd,
  storedOverride,
}: {
  envUrl?: unknown
  isProd: boolean
  storedOverride?: unknown
}): string {
  const normalizedEnv = normalizePushApiUrl(envUrl)
  if (normalizedEnv) return normalizedEnv
  if (isProd) return DEFAULT_PRODUCTION_PUSH_API_URL
  return normalizePushApiUrl(storedOverride)
}

export function getEnvPushApiUrl(): string {
  return resolvePushApiBaseUrl({
    envUrl: import.meta.env.VITE_PUSH_API_URL,
    isProd: Boolean(import.meta.env.PROD),
  })
}

export function getStoredPushApiUrlOverride(): string {
  if (typeof window === 'undefined') return ''
  try {
    return normalizePushApiUrl(
      window.localStorage.getItem(PUSH_API_URL_OVERRIDE_KEY) || '',
    )
  } catch {
    return ''
  }
}

export function setStoredPushApiUrlOverride(url: string): void {
  if (typeof window === 'undefined') return
  const cleaned = normalizePushApiUrl(url)
  try {
    if (cleaned) {
      window.localStorage.setItem(PUSH_API_URL_OVERRIDE_KEY, cleaned)
    } else {
      window.localStorage.removeItem(PUSH_API_URL_OVERRIDE_KEY)
    }
  } catch {
    // Ignore storage quota errors
  }
}

export function getPushApiBaseUrl(): string {
  const envOrProdUrl = getEnvPushApiUrl()
  if (envOrProdUrl) {
    // Discard stale manual overrides whenever env or production default is active
    if (typeof window !== 'undefined') {
      try {
        if (window.localStorage.getItem(PUSH_API_URL_OVERRIDE_KEY)) {
          window.localStorage.removeItem(PUSH_API_URL_OVERRIDE_KEY)
        }
      } catch {
        // Ignore storage access errors
      }
    }
    return envOrProdUrl
  }
  return getStoredPushApiUrlOverride()
}

export function isPushApiConfigured(): boolean {
  const url = getPushApiBaseUrl()
  return url.startsWith('https://') || url.startsWith('http://')
}

export function isBrowserPushSupported(): boolean {
  if (typeof window === 'undefined') return false
  return (
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    'Notification' in window
  )
}

export function isRunningAsStandalonePwa(): boolean {
  if (typeof window === 'undefined') return false
  const nav = window.navigator as Navigator & { standalone?: boolean }
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    nav.standalone === true
  )
}

function generateSecretHex(byteLength = 24): string {
  const bytes = new Uint8Array(byteLength)
  crypto.getRandomValues(bytes)
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
}

export function getOrCreatePushDeviceIdentity(): PushDeviceIdentity {
  if (typeof window === 'undefined') {
    return { deviceId: 'server-noop-id', deviceSecret: 'server-noop-secret-0000' }
  }
  try {
    const raw = window.localStorage.getItem(PUSH_DEVICE_STORAGE_KEY)
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<PushDeviceIdentity>
      if (
        typeof parsed.deviceId === 'string' &&
        parsed.deviceId.length >= 8 &&
        typeof parsed.deviceSecret === 'string' &&
        parsed.deviceSecret.length >= 16
      ) {
        return {
          deviceId: parsed.deviceId,
          deviceSecret: parsed.deviceSecret,
        }
      }
    }
  } catch {
    // Regenerate invalid record
  }

  const created: PushDeviceIdentity = {
    deviceId: crypto.randomUUID(),
    deviceSecret: generateSecretHex(24),
  }
  try {
    window.localStorage.setItem(PUSH_DEVICE_STORAGE_KEY, JSON.stringify(created))
  } catch {
    // Ignore storage failure
  }
  return created
}

export function urlBase64ToUint8Array(
  base64Url: string,
): Uint8Array<ArrayBuffer> {
  const normalized = base64Url.trim().replace(/-/g, '+').replace(/_/g, '/')
  const pad = (4 - (normalized.length % 4)) % 4
  const base64 = normalized + '='.repeat(pad)
  const raw = atob(base64)
  const buffer = new ArrayBuffer(raw.length)
  const output = new Uint8Array(buffer)
  for (let i = 0; i < raw.length; i += 1) {
    output[i] = raw.charCodeAt(i)
  }
  return output
}

async function fetchJson<T>(
  url: string,
  init?: RequestInit,
): Promise<{ ok: boolean; status: number; data: T & { error?: string } }> {
  try {
    const response = await fetch(url, init)
    let data: T & { error?: string }
    try {
      data = (await response.json()) as T & { error?: string }
    } catch {
      data = {} as T & { error?: string }
    }
    return { ok: response.ok, status: response.status, data }
  } catch (err) {
    return {
      ok: false,
      status: 0,
      data: {
        error:
          err instanceof Error
            ? err.message
            : 'Network unavailable or request blocked.',
      } as T & { error?: string },
    }
  }
}

export async function resolveVapidPublicKey(apiBase: string): Promise<string> {
  const envKey =
    typeof import.meta.env.VITE_VAPID_PUBLIC_KEY === 'string'
      ? import.meta.env.VITE_VAPID_PUBLIC_KEY.trim()
      : ''
  if (envKey) return envKey

  const res = await fetchJson<{ publicKey?: string }>(
    `${apiBase}/api/push/vapid-public-key`,
  )
  if (!res.ok || !res.data.publicKey) {
    throw new Error(
      res.data.error ||
        'Could not load VAPID public key from the push worker.',
    )
  }
  return res.data.publicKey.trim()
}

export function isPushSubscriptionResetStatus(status?: number): boolean {
  return status === 404 || status === 410
}

export function evaluatePermissionAndSubscription(
  hasActiveSub: boolean,
  permission: NotificationPermission | 'unsupported',
): { subscribed: boolean; permissionWarning: string } {
  if (permission === 'denied') {
    return {
      subscribed: false,
      permissionWarning:
        'Notifications are blocked in your browser site settings. Re-allow notifications for GoalSpace to receive alerts and Background Push.',
    }
  }
  if (permission !== 'granted') {
    return {
      subscribed: false,
      permissionWarning: hasActiveSub
        ? 'Browser notification permission is no longer granted. Allow notifications in site settings and re-enable Background Push.'
        : '',
    }
  }
  return { subscribed: hasActiveSub, permissionWarning: '' }
}

export async function getActivePushSubscription(
  swReg: ServiceWorkerRegistration | null,
): Promise<PushSubscription | null> {
  if (!swReg || !('pushManager' in swReg)) return null
  try {
    return await swReg.pushManager.getSubscription()
  } catch {
    return null
  }
}

export interface SubscribeDeviceOptions {
  forceRotateSubscription?: boolean
  allowPrompt?: boolean
  swReadyTimeoutMs?: number
}

export async function resolveActiveServiceWorkerRegistration(
  swReg: ServiceWorkerRegistration | null,
  timeoutMs = 8_000,
): Promise<ServiceWorkerRegistration> {
  if (swReg?.active) {
    return swReg
  }
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) {
    throw new Error('Service Worker is not supported in this browser.')
  }

  let candidate = swReg
  if (!candidate && typeof navigator.serviceWorker.register === 'function') {
    try {
      candidate = await navigator.serviceWorker.register('/sw.js', {
        scope: '/',
      })
    } catch {
      throw new Error(
        'Could not register the GoalSpace Service Worker. Reload the page over HTTPS and try again.',
      )
    }
  }

  if (candidate?.active) {
    return candidate
  }

  let timerId: ReturnType<typeof setTimeout> | undefined
  try {
    const readyReg = await Promise.race([
      navigator.serviceWorker.ready,
      new Promise<never>((_, reject) => {
        timerId = setTimeout(() => {
          reject(
            new Error(
              'Service Worker activation timed out. Reload GoalSpace and try again.',
            ),
          )
        }, timeoutMs)
      }),
    ])
    if (!readyReg?.active) {
      throw new Error(
        'Service Worker is not active yet. Reload GoalSpace and try again.',
      )
    }
    return readyReg
  } finally {
    if (timerId !== undefined) {
      clearTimeout(timerId)
    }
  }
}

export async function subscribeDeviceToWebPush(
  swReg: ServiceWorkerRegistration | null,
  options: SubscribeDeviceOptions = {},
): Promise<PushSubscription> {
  if (!isBrowserPushSupported()) {
    throw new Error(
      'Web Push is not supported in this browser context. On Android, open GoalSpace in Chrome or install it as a PWA.',
    )
  }
  const apiBase = getPushApiBaseUrl()
  if (!apiBase) {
    throw new Error(
      'Background push service URL is unavailable in this environment.',
    )
  }

  const registration = await resolveActiveServiceWorkerRegistration(
    swReg,
    options.swReadyTimeoutMs,
  )
  const permission =
    Notification.permission === 'granted'
      ? 'granted'
      : options.allowPrompt === false
        ? Notification.permission
        : await Notification.requestPermission()

  if (permission !== 'granted') {
    throw new Error(
      permission === 'denied'
        ? 'Notification permission is blocked in browser site settings.'
        : 'Notification permission was dismissed.',
    )
  }

  const vapidPublicKey = await resolveVapidPublicKey(apiBase)
  const applicationServerKey = urlBase64ToUint8Array(vapidPublicKey)

  let subscription = await registration.pushManager.getSubscription()
  if (subscription) {
    if (options.forceRotateSubscription) {
      await subscription.unsubscribe().catch(() => false)
      subscription = null
    } else {
      // Re-subscribe if existing applicationServerKey differs (e.g. rotated VAPID keys)
      const existingKey = subscription.options?.applicationServerKey
      if (existingKey) {
        const existingBytes = new Uint8Array(existingKey)
        const sameLength = existingBytes.length === applicationServerKey.length
        const sameBytes =
          sameLength &&
          existingBytes.every((b, idx) => b === applicationServerKey[idx])
        if (!sameBytes) {
          await subscription.unsubscribe().catch(() => false)
          subscription = null
        }
      }
    }
  }

  if (!subscription) {
    subscription = await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey,
    })
  }

  const identity = getOrCreatePushDeviceIdentity()
  const res = await fetchJson<{ ok?: boolean }>(
    `${apiBase}/api/push/subscribe`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        deviceId: identity.deviceId,
        deviceSecret: identity.deviceSecret,
        subscription: subscription.toJSON(),
      }),
    },
  )

  if (!res.ok) {
    throw new Error(
      res.data.error ||
        `Failed to register device subscription with push worker (HTTP ${res.status}).`,
    )
  }

  await persistPushMetaForServiceWorker(apiBase, identity, vapidPublicKey, false)

  return subscription
}

export async function registerUpdatedSubscriptionWithBackend(
  subscriptionJson: PushSubscriptionJSON,
): Promise<boolean> {
  const apiBase = getPushApiBaseUrl()
  if (!apiBase) return false
  const identity = getOrCreatePushDeviceIdentity()
  const res = await fetchJson<{ ok?: boolean }>(`${apiBase}/api/push/subscribe`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      deviceId: identity.deviceId,
      deviceSecret: identity.deviceSecret,
      subscription: subscriptionJson,
    }),
  })
  await persistPushMetaForServiceWorker(
    apiBase,
    identity,
    undefined,
    !res.ok,
  )
  return res.ok
}

export async function unsubscribeDeviceFromWebPush(
  swReg: ServiceWorkerRegistration | null,
): Promise<void> {
  const sub = await getActivePushSubscription(swReg)
  if (sub) {
    await sub.unsubscribe().catch(() => false)
  }

  const apiBase = getPushApiBaseUrl()
  if (!apiBase) return
  const identity = getOrCreatePushDeviceIdentity()
  await fetchJson(`${apiBase}/api/push/unsubscribe`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      deviceId: identity.deviceId,
      deviceSecret: identity.deviceSecret,
    }),
  }).catch(() => undefined)
}

export interface BuildPushQueueInput {
  notificationsEnabled: boolean
  reminders: Reminder[]
  tasks: Task[]
  goals: Goal[]
  affirmations: Affirmation[]
  affirmationSettings: AffirmationSettings
  upcomingSchedules: Record<string, DailyAffirmationSchedule>
  nowMs?: number
}

const MAX_SYNC_JOBS = 250

interface PartitionedPushQueue {
  jobs: PushJobPayload[]
  lastSyncedAffirmationSchedule: DailyAffirmationSchedule | null
}

function buildPartitionedPushQueue({
  notificationsEnabled,
  reminders,
  tasks,
  goals,
  affirmations,
  affirmationSettings,
  upcomingSchedules,
  nowMs = Date.now(),
}: BuildPushQueueInput): PartitionedPushQueue {
  if (!notificationsEnabled) {
    return { jobs: [], lastSyncedAffirmationSchedule: null }
  }

  const reminderJobs: PushJobPayload[] = []
  const taskById = new Map(tasks.map((t) => [t.id, t]))
  const goalById = new Map(goals.map((g) => [g.id, g]))
  const affById = new Map(affirmations.map((a) => [a.id, a]))

  for (const reminder of reminders) {
    if (!reminder.enabled || reminder.completed || reminder.notifiedAt) {
      continue
    }

    let title = reminder.title || 'Reminder'
    if (reminder.targetType === 'task') {
      const task = taskById.get(reminder.targetId)
      if (!task || isTaskCompleted(task)) continue
      title = `Task reminder: ${task.title}`
    } else if (reminder.targetType === 'goal') {
      const goal = goalById.get(reminder.targetId)
      if (!goal || goal.status === 'completed') continue
      title = `Goal reminder: ${goal.title}`
    }

    const triggerDate = parseLocalDateTime(reminder.date, reminder.time)
    if (!triggerDate) continue
    const triggerAtMs = triggerDate.getTime()
    if (triggerAtMs < nowMs - 5 * 60_000) continue

    reminderJobs.push({
      jobId: `rem:${reminder.id}`,
      kind: 'reminder',
      itemId: reminder.id,
      title,
      body:
        reminder.description ||
        formatReminderDateTime(reminder.date, reminder.time),
      tag: `goalspace-reminder-${reminder.id}`,
      section: 'reminders',
      triggerAtMs,
      expiresAtMs: triggerAtMs + 24 * 3600_000,
    })
  }

  reminderJobs.sort((a, b) => a.triggerAtMs - b.triggerAtMs)
  const keptReminders = reminderJobs.slice(0, MAX_SYNC_JOBS)
  let remainingBudget = Math.max(0, MAX_SYNC_JOBS - keptReminders.length)

  const affirmationJobs: PushJobPayload[] = []
  let lastSyncedAffirmationSchedule: DailyAffirmationSchedule | null = null

  if (!affirmationSettings.notificationsPaused && remainingBudget > 0) {
    const stepMinutes = normalizeAffirmationInterval(
      affirmationSettings.intervalMinutes,
    )
    const dailyExpiryMs = Math.min(
      15 * 60_000,
      Math.max(3 * 60_000, stepMinutes * 60_000),
    )

    const sortedDays = Object.values(upcomingSchedules).sort((a, b) =>
      a.date.localeCompare(b.date),
    )

    for (const daySchedule of sortedDays) {
      const dayJobs: PushJobPayload[] = []
      for (const slot of daySchedule.slots) {
        if (slot.status !== 'pending') continue
        const aff = affById.get(slot.affirmationId)
        if (!aff) continue
        if (!isAffirmationSlotNotifiable(slot, aff, affirmationSettings)) {
          continue
        }

        const triggerDate = parseLocalDateTime(daySchedule.date, slot.time)
        if (!triggerDate) continue
        const triggerAtMs = triggerDate.getTime()
        if (triggerAtMs < nowMs - 60_000) continue

        dayJobs.push({
          jobId:
            slot.source === 'date-override'
              ? `aff-override:${daySchedule.date}:${slot.time}:${aff.id}`
              : `aff:${daySchedule.date}:${slot.time}:${aff.id}`,
          kind: 'affirmation',
          itemId: aff.id,
          title: 'Daily Affirmation',
          body: aff.text,
          tag: `goalspace-affirmation-${daySchedule.date}-${slot.time}-${aff.id}`,
          section: 'vision',
          triggerAtMs,
          expiresAtMs:
            triggerAtMs +
            (slot.source === 'date-override' ? 15 * 60_000 : dailyExpiryMs),
        })
      }

      dayJobs.sort((a, b) => a.triggerAtMs - b.triggerAtMs)

      if (dayJobs.length <= remainingBudget) {
        affirmationJobs.push(...dayJobs)
        remainingBudget -= dayJobs.length
        lastSyncedAffirmationSchedule = daySchedule
      } else if (affirmationJobs.length === 0) {
        // Even the first day exceeds remaining capacity; keep earliest slots up to budget
        affirmationJobs.push(...dayJobs.slice(0, remainingBudget))
        lastSyncedAffirmationSchedule = daySchedule
        break
      } else {
        // Stop before splitting future days; Cloudflare Cron rolls forward seamlessly
        break
      }
    }
  }

  return {
    jobs: [...keptReminders, ...affirmationJobs].sort(
      (a, b) => a.triggerAtMs - b.triggerAtMs,
    ),
    lastSyncedAffirmationSchedule,
  }
}

/**
 * Builds the exact UTC-timestamped notification queue to store on the push worker
 * so Reminders and multi-day Affirmations fire on schedule while the browser/PWA is closed.
 * Prioritizes reminders so dense affirmation intervals cannot crowd out reminders.
 */
export function buildPushSyncQueue(input: BuildPushQueueInput): PushJobPayload[] {
  return buildPartitionedPushQueue(input).jobs
}

export function buildAffirmationCycleConfigPayload({
  notificationsEnabled,
  affirmations,
  affirmationSettings,
  upcomingSchedules,
  syncedScheduleOverride,
}: {
  notificationsEnabled: boolean
  affirmations: Affirmation[]
  affirmationSettings: AffirmationSettings
  upcomingSchedules: Record<string, DailyAffirmationSchedule>
  syncedScheduleOverride?: DailyAffirmationSchedule | null
}): AffirmationCycleConfigPayload {
  const activeAffirmations = getActiveDailyCycleAffirmations(affirmations).map(
    (a) => ({
      id: a.id,
      text: a.text,
    }),
  )

  const dateOverrides = affirmations
    .filter(
      (a) =>
        !a.paused &&
        isAffirmationDateOverride(a) &&
        a.notifyEnabled &&
        Boolean(a.notifyTime),
    )
    .map((a) => ({
      id: a.id,
      text: a.text,
      scheduledDate: a.scheduledDate,
      notifyTime: a.notifyTime as string,
    }))

  const sortedDates = Object.keys(upcomingSchedules).sort()
  const fallbackDate =
    sortedDates.length > 0 ? sortedDates[sortedDates.length - 1] : ''
  const lastSchedule =
    syncedScheduleOverride ??
    (fallbackDate ? upcomingSchedules[fallbackDate] : undefined)
  const lastScheduledDate = lastSchedule?.date ?? fallbackDate

  let timezone: string
  try {
    timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'
  } catch {
    timezone = 'UTC'
  }

  return {
    notificationsEnabled,
    affirmationsPaused: affirmationSettings.notificationsPaused,
    windowStart: affirmationSettings.windowStart,
    windowEnd: affirmationSettings.windowEnd,
    intervalMinutes: normalizeAffirmationInterval(
      affirmationSettings.intervalMinutes,
    ),
    timezone,
    timezoneOffsetMinutes: -new Date().getTimezoneOffset(),
    activeAffirmations,
    dateOverrides,
    cycleIndex: lastSchedule?.nextCycleIndex ?? 0,
    lastScheduledDate,
  }
}

export function buildPushSyncBundle(input: BuildPushQueueInput): {
  jobs: PushJobPayload[]
  cycleConfig: AffirmationCycleConfigPayload
} {
  const { jobs, lastSyncedAffirmationSchedule } =
    buildPartitionedPushQueue(input)
  return {
    jobs,
    cycleConfig: buildAffirmationCycleConfigPayload({
      notificationsEnabled: input.notificationsEnabled,
      affirmations: input.affirmations,
      affirmationSettings: input.affirmationSettings,
      upcomingSchedules: input.upcomingSchedules,
      syncedScheduleOverride: lastSyncedAffirmationSchedule,
    }),
  }
}

export async function syncPushQueueToBackend(
  jobs: PushJobPayload[],
  affirmationConfig?: AffirmationCycleConfigPayload,
  keepalive = false,
): Promise<{
  ok: boolean
  queuedCount: number
  notSubscribed?: boolean
  error?: string
}> {
  const apiBase = getPushApiBaseUrl()
  if (!apiBase) {
    return { ok: false, queuedCount: 0, error: 'Push backend not configured.' }
  }
  const identity = getOrCreatePushDeviceIdentity()
  const res = await fetchJson<{ ok?: boolean; queuedCount?: number }>(
    `${apiBase}/api/push/sync`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      keepalive,
      body: JSON.stringify({
        deviceId: identity.deviceId,
        deviceSecret: identity.deviceSecret,
        jobs,
        affirmationConfig,
      }),
    },
  )

  if (!res.ok) {
    return {
      ok: false,
      queuedCount: 0,
      notSubscribed: res.status === 404,
      error: res.data.error || `Sync failed (HTTP ${res.status}).`,
    }
  }

  return {
    ok: true,
    queuedCount: Number(res.data.queuedCount ?? jobs.length),
  }
}

export async function sendTestPushNotification(): Promise<{
  ok: boolean
  status?: number
  error?: string
}> {
  const apiBase = getPushApiBaseUrl()
  if (!apiBase) {
    return { ok: false, error: 'Push backend URL is not configured.' }
  }
  const identity = getOrCreatePushDeviceIdentity()
  const res = await fetchJson<{ ok?: boolean; status?: number }>(
    `${apiBase}/api/push/test`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        deviceId: identity.deviceId,
        deviceSecret: identity.deviceSecret,
      }),
    },
  )

  if (!res.ok || !res.data.ok) {
    return {
      ok: false,
      status: res.data.status ?? res.status,
      error:
        res.data.error || `Test push failed with HTTP ${res.status}.`,
    }
  }

  return { ok: true, status: res.data.status ?? res.status }
}

export interface TestPushResult {
  ok: boolean
  status?: number
  error?: string
}

export interface TestPushRecoveryDeps {
  permission: NotificationPermission | 'unsupported'
  hasSwRegistration: boolean
  sendTest: () => Promise<TestPushResult>
  recover: (rotateExpiredSubscription: boolean) => Promise<boolean>
}

export interface TestPushRecoveryOutcome {
  ok: boolean
  status?: number
  resetSubscription: boolean
  recovered: boolean
  statusMessage: string
  errorMessage: string
}

/**
 * Coordinates bounded recovery when a test push encounters HTTP 404 (missing server row,
 * preserve still-valid browser subscription) or 410 (expired endpoint, rotate subscription).
 * Unrelated errors (400/401/403/500) never trigger subscription reset or recovery.
 */
export async function runTestPushWithRecovery({
  permission,
  hasSwRegistration,
  sendTest,
  recover,
}: TestPushRecoveryDeps): Promise<TestPushRecoveryOutcome> {
  const res = await sendTest()
  if (res.ok) {
    return {
      ok: true,
      status: res.status,
      resetSubscription: false,
      recovered: false,
      statusMessage: `Push service accepted the test notification (HTTP ${res.status}). Check your system/device notification tray.`,
      errorMessage: '',
    }
  }

  if (!isPushSubscriptionResetStatus(res.status)) {
    return {
      ok: false,
      status: res.status,
      resetSubscription: false,
      recovered: false,
      statusMessage: '',
      errorMessage: res.error || 'Failed to send test push.',
    }
  }

  if (permission !== 'granted' || !hasSwRegistration) {
    return {
      ok: false,
      status: res.status,
      resetSubscription: true,
      recovered: false,
      statusMessage: '',
      errorMessage:
        res.error ||
        'Background push subscription is missing or expired on the server. Re-enable Background Push to continue.',
    }
  }

  const rotateFirst = res.status === 410
  const firstRecovered = await recover(rotateFirst)
  if (!firstRecovered) {
    return {
      ok: false,
      status: res.status,
      resetSubscription: true,
      recovered: false,
      statusMessage: '',
      errorMessage: '',
    }
  }

  const retry1 = await sendTest()
  if (retry1.ok) {
    return {
      ok: true,
      status: retry1.status,
      resetSubscription: false,
      recovered: true,
      statusMessage: `Restored server push subscription and sent test notification (HTTP ${retry1.status}). Check your system/device notification tray.`,
      errorMessage: '',
    }
  }

  // If 404 preserved an endpoint that turned out to be 410 Gone at FCM, rotate once and stop
  if (!rotateFirst && retry1.status === 410) {
    const rotated = await recover(true)
    if (!rotated) {
      return {
        ok: false,
        status: 410,
        resetSubscription: true,
        recovered: false,
        statusMessage: '',
        errorMessage: '',
      }
    }
    const retry2 = await sendTest()
    if (retry2.ok) {
      return {
        ok: true,
        status: retry2.status,
        resetSubscription: false,
        recovered: true,
        statusMessage: `Rotated expired push subscription and sent test notification (HTTP ${retry2.status}). Check your system/device notification tray.`,
        errorMessage: '',
      }
    }
    const stillReset = isPushSubscriptionResetStatus(retry2.status)
    return {
      ok: false,
      status: retry2.status,
      resetSubscription: stillReset,
      recovered: !stillReset,
      statusMessage: '',
      errorMessage: retry2.error || 'Subscription rotated, but test push failed.',
    }
  }

  const stillReset = isPushSubscriptionResetStatus(retry1.status)
  return {
    ok: false,
    status: retry1.status,
    resetSubscription: stillReset,
    recovered: !stillReset,
    statusMessage: '',
    errorMessage: retry1.error || 'Subscription restored, but test push failed.',
  }
}

export async function fetchPushStatusAndReceipts(
  acknowledgeIds: string[] = [],
): Promise<PushStatusResponse | null> {
  const apiBase = getPushApiBaseUrl()
  if (!apiBase) return null
  const identity = getOrCreatePushDeviceIdentity()
  try {
    const res = await fetchJson<PushStatusResponse>(
      `${apiBase}/api/push/status`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          deviceId: identity.deviceId,
          deviceSecret: identity.deviceSecret,
          acknowledgeIds,
        }),
      },
    )
    if (!res.ok) return null
    const subscribed = Boolean(res.data.subscribed)
    if (subscribed) {
      await persistPushMetaForServiceWorker(apiBase, identity)
    }
    return {
      subscribed,
      endpointHash:
        typeof res.data.endpointHash === 'string'
          ? res.data.endpointHash
          : undefined,
      updatedAt: res.data.updatedAt,
      queuedJobs: Number(res.data.queuedJobs ?? 0),
      receipts: Array.isArray(res.data.receipts) ? res.data.receipts : [],
      cycleState: res.data.cycleState ?? null,
    }
  } catch {
    return null
  }
}
