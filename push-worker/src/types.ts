export interface D1Meta {
  changes?: number
}

export interface D1Result<T = Record<string, unknown>> {
  results: T[]
  success: boolean
  meta: D1Meta
}

export interface D1PreparedStatement {
  bind(...values: unknown[]): D1PreparedStatement
  first<T = Record<string, unknown>>(colName?: string): Promise<T | null>
  run<T = Record<string, unknown>>(): Promise<D1Result<T>>
  all<T = Record<string, unknown>>(): Promise<D1Result<T>>
}

export interface D1Database {
  prepare(query: string): D1PreparedStatement
  batch<T = unknown>(statements: D1PreparedStatement[]): Promise<D1Result<T>[]>
}

export interface ScheduledController {
  cron: string
  scheduledTime: number
}

export interface ExecutionContext {
  waitUntil(promise: Promise<unknown>): void
  passThroughOnException(): void
}

export interface Env {
  GOALSPACE_DB?: D1Database
  VAPID_PUBLIC_KEY?: string
  VAPID_PRIVATE_KEY?: string
  VAPID_SUBJECT?: string
  ALLOWED_ORIGIN?: string
}

export interface WebPushSubscriptionInput {
  endpoint: string
  keys: {
    p256dh: string
    auth: string
  }
}

export interface PushJobInput {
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

export interface ActiveAffirmationConfigItem {
  id: string
  text: string
}

export interface DateOverrideConfigItem {
  id: string
  text: string
  scheduledDate: string
  notifyTime: string
}

export interface AffirmationCycleConfigInput {
  notificationsEnabled: boolean
  affirmationsPaused: boolean
  windowStart: string
  windowEnd: string
  intervalMinutes: number
  timezone: string
  timezoneOffsetMinutes: number
  activeAffirmations: ActiveAffirmationConfigItem[]
  dateOverrides: DateOverrideConfigItem[]
  cycleIndex: number
  lastScheduledDate: string
}

export interface PushSubscriptionRow {
  device_id: string
  secret_hash: string
  endpoint: string
  p256dh: string
  auth: string
  updated_at: string
}

export interface DuePushJobRow {
  job_id: string
  device_id: string
  kind: string
  item_id: string
  title: string
  body: string
  tag: string
  section: string
  trigger_at_ms: number
  expires_at_ms: number
  endpoint: string
  p256dh: string
  auth: string
}

export interface PushReceiptRow {
  receipt_id: string
  device_id: string
  kind: string
  item_id: string
  delivered_at: string
  status: string
}

export interface PushAffirmationConfigRow {
  device_id: string
  notifications_enabled: number
  affirmations_paused: number
  window_start: string
  window_end: string
  interval_minutes: number
  timezone: string
  timezone_offset_minutes: number
  active_affirmations_json: string
  date_overrides_json: string
  cycle_index: number
  last_scheduled_date: string
  updated_at: string
}
