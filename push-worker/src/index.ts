import {
  buildServerDayAffirmationJobs,
  getLocalDateKeyForUtcMs,
  sanitizeAffirmationCycleConfig,
} from './schedule'
import type {
  D1Database,
  DuePushJobRow,
  Env,
  ExecutionContext,
  PushAffirmationConfigRow,
  PushJobInput,
  PushReceiptRow,
  PushSubscriptionRow,
  ScheduledController,
  WebPushSubscriptionInput,
} from './types'
import { sendWebPushNotification, sha256Hex, type VapidConfig } from './webpush'

const MAX_JOBS_PER_DEVICE = 250
const MAX_DUE_BATCH = 40
const D1_BATCH_CHUNK_SIZE = 50

async function executeInBatches(
  db: D1Database,
  statements: Parameters<D1Database['batch']>[0],
): Promise<void> {
  for (let i = 0; i < statements.length; i += D1_BATCH_CHUNK_SIZE) {
    await db.batch(statements.slice(i, i + D1_BATCH_CHUNK_SIZE))
  }
}

function getCorsHeaders(env: Env, request: Request): Record<string, string> {
  const configured = (env.ALLOWED_ORIGIN || '*').trim()
  const reqOrigin = request.headers.get('Origin') || '*'
  const allowOrigin =
    configured === '*'
      ? '*'
      : configured
            .split(',')
            .map((s) => s.trim())
            .includes(reqOrigin)
        ? reqOrigin
        : configured.split(',')[0].trim()

  return {
    'Access-Control-Allow-Origin': allowOrigin,
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, X-Device-Secret',
  }
}

function jsonResponse(
  body: unknown,
  status: number,
  corsHeaders: Record<string, string>,
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json',
      ...corsHeaders,
    },
  })
}

function getVapidConfig(env: Env): VapidConfig | null {
  if (!env.VAPID_PUBLIC_KEY || !env.VAPID_PRIVATE_KEY || !env.VAPID_SUBJECT) {
    return null
  }
  return {
    publicKey: env.VAPID_PUBLIC_KEY.trim(),
    privateKey: env.VAPID_PRIVATE_KEY.trim(),
    subject: env.VAPID_SUBJECT.trim(),
  }
}

function isValidSubscription(value: unknown): value is WebPushSubscriptionInput {
  if (!value || typeof value !== 'object') return false
  const sub = value as Record<string, unknown>
  if (typeof sub.endpoint !== 'string' || !sub.endpoint.startsWith('https://')) {
    return false
  }
  if (!sub.keys || typeof sub.keys !== 'object') return false
  const keys = sub.keys as Record<string, unknown>
  return (
    typeof keys.p256dh === 'string' &&
    keys.p256dh.length > 20 &&
    typeof keys.auth === 'string' &&
    keys.auth.length > 10
  )
}

function sanitizeJobs(rawJobs: unknown): PushJobInput[] {
  if (!Array.isArray(rawJobs)) return []
  const reminderJobs: PushJobInput[] = []
  const affirmationJobs: PushJobInput[] = []
  for (const item of rawJobs) {
    if (!item || typeof item !== 'object') continue
    const obj = item as Record<string, unknown>
    if (
      typeof obj.jobId !== 'string' ||
      (obj.kind !== 'reminder' && obj.kind !== 'affirmation') ||
      typeof obj.itemId !== 'string' ||
      typeof obj.title !== 'string' ||
      typeof obj.body !== 'string' ||
      typeof obj.tag !== 'string' ||
      typeof obj.section !== 'string' ||
      typeof obj.triggerAtMs !== 'number' ||
      !Number.isFinite(obj.triggerAtMs) ||
      typeof obj.expiresAtMs !== 'number' ||
      !Number.isFinite(obj.expiresAtMs)
    ) {
      continue
    }
    const entry: PushJobInput = {
      jobId: obj.jobId.slice(0, 128),
      kind: obj.kind,
      itemId: obj.itemId.slice(0, 128),
      title: obj.title.slice(0, 160),
      body: obj.body.slice(0, 320),
      tag: obj.tag.slice(0, 128),
      section: obj.section.slice(0, 32),
      triggerAtMs: Math.round(obj.triggerAtMs),
      expiresAtMs: Math.round(obj.expiresAtMs),
    }
    if (entry.kind === 'reminder') {
      reminderJobs.push(entry)
    } else {
      affirmationJobs.push(entry)
    }
    if (reminderJobs.length + affirmationJobs.length >= MAX_JOBS_PER_DEVICE * 3) {
      break
    }
  }
  reminderJobs.sort((a, b) => a.triggerAtMs - b.triggerAtMs)
  affirmationJobs.sort((a, b) => a.triggerAtMs - b.triggerAtMs)
  const keptReminders = reminderJobs.slice(0, MAX_JOBS_PER_DEVICE)
  const affBudget = Math.max(0, MAX_JOBS_PER_DEVICE - keptReminders.length)
  return [...keptReminders, ...affirmationJobs.slice(0, affBudget)].sort(
    (a, b) => a.triggerAtMs - b.triggerAtMs,
  )
}

async function authenticateDevice(
  db: D1Database,
  deviceId: string,
  deviceSecret: string,
): Promise<PushSubscriptionRow | null> {
  const row = await db
    .prepare(
      'SELECT device_id, secret_hash, endpoint, p256dh, auth, updated_at FROM push_subscriptions WHERE device_id = ?',
    )
    .bind(deviceId)
    .first<PushSubscriptionRow>()

  if (!row) return null
  const secretHash = await sha256Hex(deviceSecret)
  if (row.secret_hash !== secretHash) {
    throw new Error('UNAUTHORIZED_DEVICE')
  }
  return row
}

async function deleteDeviceRecords(
  db: D1Database,
  deviceId: string,
): Promise<void> {
  await db.batch([
    db.prepare('DELETE FROM push_jobs WHERE device_id = ?').bind(deviceId),
    db
      .prepare('DELETE FROM push_subscriptions WHERE device_id = ?')
      .bind(deviceId),
    db.prepare('DELETE FROM push_receipts WHERE device_id = ?').bind(deviceId),
    db
      .prepare('DELETE FROM push_affirmation_configs WHERE device_id = ?')
      .bind(deviceId),
  ])
}

/**
 * Automatically rolls daily affirmation schedules forward on the server
 * whenever a subscribed device crosses into a new local calendar day,
 * even if the user has not opened GoalSpace.
 */
async function ensureUpcomingAffirmationJobs(
  db: D1Database,
  nowMs: number,
): Promise<number> {
  // Maximum forward timezone offset is UTC+14:00 (+1 day ahead of UTC).
  // Skip configs already scheduled past utcTomorrow to minimize steady-state D1 reads.
  const utcTomorrow = getLocalDateKeyForUtcMs(
    nowMs + 14 * 3600_000,
    'UTC',
    0,
  )

  let configsRes: { results: PushAffirmationConfigRow[] }
  try {
    configsRes = await db
      .prepare(
        `SELECT c.*
         FROM push_affirmation_configs c
         JOIN push_subscriptions s ON s.device_id = c.device_id
         WHERE c.notifications_enabled = 1
           AND c.affirmations_paused = 0
           AND c.last_scheduled_date <= ?`,
      )
      .bind(utcTomorrow)
      .all<PushAffirmationConfigRow>()
  } catch {
    // Gracefully no-op if push_affirmation_configs table has not been migrated yet
    return 0
  }

  let scheduledCount = 0
  const nowIso = new Date(nowMs).toISOString()

  for (const config of configsRes.results) {
    try {
      const localToday = getLocalDateKeyForUtcMs(
        nowMs,
        config.timezone,
        config.timezone_offset_minutes,
      )
      if (config.last_scheduled_date >= localToday) {
        continue
      }

      const { jobs, nextCycleIndex } = buildServerDayAffirmationJobs(
        config,
        localToday,
        nowMs,
      )

      const statements = [
        ...jobs.map((job) =>
          db
            .prepare(
              `INSERT OR IGNORE INTO push_jobs (
                 job_id, device_id, kind, item_id, title, body, tag, section,
                 trigger_at_ms, expires_at_ms, created_at
               ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            )
            .bind(
              `${config.device_id}:${job.jobId}`,
              config.device_id,
              job.kind,
              job.itemId,
              job.title,
              job.body,
              job.tag,
              job.section,
              job.triggerAtMs,
              job.expiresAtMs,
              nowIso,
            ),
        ),
        db
          .prepare(
            `UPDATE push_affirmation_configs
             SET cycle_index = ?, last_scheduled_date = ?, updated_at = ?
             WHERE device_id = ?`,
          )
          .bind(nextCycleIndex, localToday, nowIso, config.device_id),
      ]

      await executeInBatches(db, statements)
      scheduledCount += jobs.length
    } catch {
      // Isolate individual config failures so one malformed row never blocks other devices
    }
  }

  return scheduledCount
}

async function processDueJobs(
  db: D1Database,
  vapid: VapidConfig,
  nowMs: number,
): Promise<{ sent: number; expiredDeleted: number; staleSubscriptionsRemoved: number }> {
  // Remove expired jobs first so stale items never pile up
  const expiredRes = await db
    .prepare('DELETE FROM push_jobs WHERE expires_at_ms < ?')
    .bind(nowMs)
    .run()

  const dueRes = await db
    .prepare(
      `SELECT j.job_id, j.device_id, j.kind, j.item_id, j.title, j.body, j.tag, j.section,
              j.trigger_at_ms, j.expires_at_ms, s.endpoint, s.p256dh, s.auth
       FROM push_jobs j
       JOIN push_subscriptions s ON s.device_id = j.device_id
       WHERE j.trigger_at_ms <= ?
       ORDER BY j.trigger_at_ms ASC
       LIMIT ?`,
    )
    .bind(nowMs, MAX_DUE_BATCH)
    .all<DuePushJobRow>()

  let sent = 0
  let staleSubscriptionsRemoved = 0
  const staleDevices = new Set<string>()
  const nowIso = new Date(nowMs).toISOString()

  for (const job of dueRes.results) {
    if (staleDevices.has(job.device_id)) continue

    // Atomically claim the job before calling fetch() so overlapping cron invocations
    // or Worker restarts cannot double-deliver the same notification.
    const claimRes = await db
      .prepare('DELETE FROM push_jobs WHERE job_id = ?')
      .bind(job.job_id)
      .run()
    if ((claimRes.meta.changes ?? 0) === 0) {
      continue
    }

    const requeueTransient = async () => {
      const retryAtMs = Math.max(job.trigger_at_ms, nowMs + 60_000)
      if (retryAtMs >= job.expires_at_ms) return
      await db
        .prepare(
          `INSERT OR IGNORE INTO push_jobs (
             job_id, device_id, kind, item_id, title, body, tag, section,
             trigger_at_ms, expires_at_ms, created_at
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .bind(
          job.job_id,
          job.device_id,
          job.kind,
          job.item_id,
          job.title,
          job.body,
          job.tag,
          job.section,
          retryAtMs,
          job.expires_at_ms,
          nowIso,
        )
        .run()
    }

    try {
      const remainingMs = job.expires_at_ms - nowMs
      if (remainingMs <= 0) {
        continue
      }
      const maxTtlSeconds = job.kind === 'affirmation' ? 900 : 86_400
      const ttlSeconds = Math.min(
        maxTtlSeconds,
        Math.max(1, Math.floor(remainingMs / 1000)),
      )

      const result = await sendWebPushNotification(
        {
          endpoint: job.endpoint,
          keys: { p256dh: job.p256dh, auth: job.auth },
        },
        {
          title: job.title,
          body: job.body,
          tag: job.tag,
          section: job.section,
          kind: job.kind,
          itemId: job.item_id,
          deliveredAt: nowIso,
          expiresAtMs: job.expires_at_ms,
        },
        vapid,
        {
          ttlSeconds,
          urgency: 'high',
        },
      )

      if (result.ok) {
        sent += 1
        await db
          .prepare(
            `INSERT INTO push_receipts (receipt_id, device_id, kind, item_id, delivered_at, status)
             VALUES (?, ?, ?, ?, ?, 'delivered')
             ON CONFLICT(receipt_id) DO UPDATE SET delivered_at = excluded.delivered_at`,
          )
          .bind(
            `${job.device_id}:${job.kind}:${job.item_id}:${job.trigger_at_ms}`,
            job.device_id,
            job.kind,
            job.item_id,
            nowIso,
          )
          .run()
      } else if (result.gone) {
        staleDevices.add(job.device_id)
        staleSubscriptionsRemoved += 1
        await deleteDeviceRecords(db, job.device_id)
      } else if (result.status === 429 || result.status >= 500) {
        await requeueTransient()
      }
    } catch {
      await requeueTransient()
    }
  }

  return {
    sent,
    expiredDeleted: expiredRes.meta.changes ?? 0,
    staleSubscriptionsRemoved,
  }
}

export async function handleWorkerRequest(
  request: Request,
  env: Env,
): Promise<Response> {
  const cors = getCorsHeaders(env, request)

  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: cors })
  }

  const url = new URL(request.url)
  const db = env.GOALSPACE_DB
  const vapid = getVapidConfig(env)

  if (request.method === 'GET' && url.pathname === '/api/push/health') {
    return jsonResponse(
      {
        ok: Boolean(db && vapid),
        dbConfigured: Boolean(db),
        vapidConfigured: Boolean(vapid),
        now: new Date().toISOString(),
      },
      200,
      cors,
    )
  }

  if (
    request.method === 'GET' &&
    url.pathname === '/api/push/vapid-public-key'
  ) {
    if (!vapid) {
      return jsonResponse(
        {
          error:
            'VAPID secrets are not configured on the push worker yet.',
        },
        500,
        cors,
      )
    }
    return jsonResponse({ publicKey: vapid.publicKey }, 200, cors)
  }

  if (!db) {
    return jsonResponse(
      { error: 'Cloudflare D1 binding GOALSPACE_DB is not configured.' },
      500,
      cors,
    )
  }

  if (!vapid) {
    return jsonResponse(
      { error: 'VAPID secrets are not configured on the push worker.' },
      500,
      cors,
    )
  }

  if (request.method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed' }, 405, cors)
  }

  let body: Record<string, unknown>
  try {
    body = (await request.json()) as Record<string, unknown>
  } catch {
    return jsonResponse({ error: 'Invalid JSON request body.' }, 400, cors)
  }

  const deviceId =
    typeof body.deviceId === 'string' ? body.deviceId.trim() : ''
  const deviceSecret =
    typeof body.deviceSecret === 'string'
      ? body.deviceSecret.trim()
      : (request.headers.get('X-Device-Secret') || '').trim()

  if (deviceId.length < 8 || deviceSecret.length < 16) {
    return jsonResponse(
      { error: 'Missing or invalid device credentials.' },
      400,
      cors,
    )
  }

  try {
    if (url.pathname === '/api/push/subscribe') {
      if (!isValidSubscription(body.subscription)) {
        return jsonResponse(
          { error: 'Invalid Web Push subscription payload.' },
          400,
          cors,
        )
      }

      const secretHash = await sha256Hex(deviceSecret)
      const existing = await db
        .prepare(
          'SELECT device_id, secret_hash FROM push_subscriptions WHERE device_id = ?',
        )
        .bind(deviceId)
        .first<{ device_id: string; secret_hash: string }>()

      if (existing && existing.secret_hash !== secretHash) {
        return jsonResponse(
          { error: 'Device credential mismatch.' },
          403,
          cors,
        )
      }

      const nowIso = new Date().toISOString()
      await db
        .prepare(
          `INSERT INTO push_subscriptions (device_id, secret_hash, endpoint, p256dh, auth, updated_at)
           VALUES (?, ?, ?, ?, ?, ?)
           ON CONFLICT(device_id) DO UPDATE SET
             endpoint = excluded.endpoint,
             p256dh = excluded.p256dh,
             auth = excluded.auth,
             updated_at = excluded.updated_at`,
        )
        .bind(
          deviceId,
          secretHash,
          body.subscription.endpoint,
          body.subscription.keys.p256dh,
          body.subscription.keys.auth,
          nowIso,
        )
        .run()

      return jsonResponse({ ok: true, subscribedAt: nowIso }, 200, cors)
    }

    if (url.pathname === '/api/push/unsubscribe') {
      await authenticateDevice(db, deviceId, deviceSecret)
      await deleteDeviceRecords(db, deviceId)
      return jsonResponse({ ok: true }, 200, cors)
    }

    if (url.pathname === '/api/push/sync') {
      const sub = await authenticateDevice(db, deviceId, deviceSecret)
      if (!sub) {
        return jsonResponse(
          { error: 'Device is not subscribed to Web Push yet.' },
          404,
          cors,
        )
      }

      const jobs = sanitizeJobs(body.jobs)
      const cycleConfig = sanitizeAffirmationCycleConfig(body.affirmationConfig)
      const nowIso = new Date().toISOString()
      const statements = [
        db.prepare('DELETE FROM push_jobs WHERE device_id = ?').bind(deviceId),
        ...jobs.map((job) =>
          db
            .prepare(
              `INSERT INTO push_jobs (
                 job_id, device_id, kind, item_id, title, body, tag, section,
                 trigger_at_ms, expires_at_ms, created_at
               ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            )
            .bind(
              `${deviceId}:${job.jobId}`,
              deviceId,
              job.kind,
              job.itemId,
              job.title,
              job.body,
              job.tag,
              job.section,
              job.triggerAtMs,
              job.expiresAtMs,
              nowIso,
            ),
        ),
      ]
      if (cycleConfig) {
        statements.push(
          db
            .prepare(
              `INSERT INTO push_affirmation_configs (
                 device_id, notifications_enabled, affirmations_paused,
                 window_start, window_end, interval_minutes,
                 timezone, timezone_offset_minutes,
                 active_affirmations_json, date_overrides_json,
                 cycle_index, last_scheduled_date, updated_at
               ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
               ON CONFLICT(device_id) DO UPDATE SET
                 notifications_enabled = excluded.notifications_enabled,
                 affirmations_paused = excluded.affirmations_paused,
                 window_start = excluded.window_start,
                 window_end = excluded.window_end,
                 interval_minutes = excluded.interval_minutes,
                 timezone = excluded.timezone,
                 timezone_offset_minutes = excluded.timezone_offset_minutes,
                 active_affirmations_json = excluded.active_affirmations_json,
                 date_overrides_json = excluded.date_overrides_json,
                 cycle_index = excluded.cycle_index,
                 last_scheduled_date = excluded.last_scheduled_date,
                 updated_at = excluded.updated_at`,
            )
            .bind(
              deviceId,
              cycleConfig.notificationsEnabled ? 1 : 0,
              cycleConfig.affirmationsPaused ? 1 : 0,
              cycleConfig.windowStart,
              cycleConfig.windowEnd,
              cycleConfig.intervalMinutes,
              cycleConfig.timezone,
              cycleConfig.timezoneOffsetMinutes,
              JSON.stringify(cycleConfig.activeAffirmations),
              JSON.stringify(cycleConfig.dateOverrides),
              cycleConfig.cycleIndex,
              cycleConfig.lastScheduledDate,
              nowIso,
            ),
        )
      }
      await executeInBatches(db, statements)
      return jsonResponse(
        { ok: true, queuedCount: jobs.length, syncedAt: nowIso },
        200,
        cors,
      )
    }

    if (url.pathname === '/api/push/test') {
      const sub = await authenticateDevice(db, deviceId, deviceSecret)
      if (!sub) {
        return jsonResponse(
          { error: 'Device is not subscribed to Web Push yet.' },
          404,
          cors,
        )
      }

      const nowIso = new Date().toISOString()
      const result = await sendWebPushNotification(
        {
          endpoint: sub.endpoint,
          keys: { p256dh: sub.p256dh, auth: sub.auth },
        },
        {
          title: 'GoalSpace Test Notification',
          body: 'Real Web Push delivery is configured and active on this device.',
          tag: 'goalspace-test-push',
          section: 'settings',
          kind: 'test',
          deliveredAt: nowIso,
        },
        vapid,
      )

      if (result.gone) {
        await deleteDeviceRecords(db, deviceId)
        return jsonResponse(
          {
            ok: false,
            status: result.status,
            error:
              'This browser push subscription expired (410 Gone). Re-enable Background Push on this device.',
          },
          410,
          cors,
        )
      }

      if (!result.ok) {
        return jsonResponse(
          {
            ok: false,
            status: result.status,
            error:
              result.errorText ||
              `Push service rejected notification with HTTP ${result.status}.`,
          },
          502,
          cors,
        )
      }

      return jsonResponse(
        { ok: true, status: result.status, sentAt: nowIso },
        200,
        cors,
      )
    }

    if (url.pathname === '/api/push/status') {
      const sub = await authenticateDevice(db, deviceId, deviceSecret)
      if (!sub) {
        return jsonResponse(
          { subscribed: false, queuedJobs: 0, receipts: [] },
          200,
          cors,
        )
      }

      const ackIds = Array.isArray(body.acknowledgeIds)
        ? body.acknowledgeIds.filter((id): id is string => typeof id === 'string')
        : []

      if (ackIds.length > 0) {
        await db.batch(
          ackIds.slice(0, 100).map((rid) =>
            db
              .prepare(
                'DELETE FROM push_receipts WHERE receipt_id = ? AND device_id = ?',
              )
              .bind(rid, deviceId),
          ),
        )
      }

      const countRow = await db
        .prepare('SELECT COUNT(*) AS count FROM push_jobs WHERE device_id = ?')
        .bind(deviceId)
        .first<{ count: number }>()

      const receiptsRes = await db
        .prepare(
          'SELECT receipt_id, device_id, kind, item_id, delivered_at, status FROM push_receipts WHERE device_id = ? ORDER BY delivered_at DESC LIMIT 100',
        )
        .bind(deviceId)
        .all<PushReceiptRow>()

      let cycleState: { cycleIndex: number; lastScheduledDate: string } | null =
        null
      try {
        const cfgRow = await db
          .prepare(
            'SELECT cycle_index, last_scheduled_date FROM push_affirmation_configs WHERE device_id = ?',
          )
          .bind(deviceId)
          .first<{ cycle_index: number; last_scheduled_date: string }>()
        if (cfgRow) {
          cycleState = {
            cycleIndex: cfgRow.cycle_index,
            lastScheduledDate: cfgRow.last_scheduled_date,
          }
        }
      } catch {
        // Optional before schema migration
      }

      const endpointHash = await sha256Hex(sub.endpoint)

      return jsonResponse(
        {
          subscribed: true,
          endpointHash,
          updatedAt: sub.updated_at,
          queuedJobs: Number(countRow?.count ?? 0),
          receipts: receiptsRes.results,
          cycleState,
        },
        200,
        cors,
      )
    }

    return jsonResponse({ error: 'Not found' }, 404, cors)
  } catch (err) {
    if (err instanceof Error && err.message === 'UNAUTHORIZED_DEVICE') {
      return jsonResponse(
        { error: 'Device credential mismatch.' },
        403,
        cors,
      )
    }
    return jsonResponse(
      {
        error:
          err instanceof Error ? err.message : 'Unexpected push worker error.',
      },
      500,
      cors,
    )
  }
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    return handleWorkerRequest(request, env)
  },

  async scheduled(
    _controller: ScheduledController,
    env: Env,
    ctx: ExecutionContext,
  ): Promise<void> {
    const db = env.GOALSPACE_DB
    const vapid = getVapidConfig(env)
    if (!db || !vapid) return
    ctx.waitUntil(
      (async () => {
        const nowMs = Date.now()
        await ensureUpcomingAffirmationJobs(db, nowMs)
        await processDueJobs(db, vapid, nowMs)

        // Hourly housekeeping: prune receipts older than 7 days and clean orphaned rows
        if (Math.floor(nowMs / 60_000) % 60 === 0) {
          const cutoffIso = new Date(nowMs - 7 * 86_400_000).toISOString()
          await db.batch([
            db
              .prepare('DELETE FROM push_receipts WHERE delivered_at < ?')
              .bind(cutoffIso),
            db.prepare(
              'DELETE FROM push_jobs WHERE device_id NOT IN (SELECT device_id FROM push_subscriptions)',
            ),
            db.prepare(
              'DELETE FROM push_affirmation_configs WHERE device_id NOT IN (SELECT device_id FROM push_subscriptions)',
            ),
          ])
        }
      })(),
    )
  },
}
