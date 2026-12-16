import type {
  ActiveAffirmationConfigItem,
  AffirmationCycleConfigInput,
  DateOverrideConfigItem,
  PushAffirmationConfigRow,
  PushJobInput,
} from './types'

const MAX_SLOTS_PER_DAY = 200

export function parseTimeToMinutes(timeStr?: string): number | null {
  if (!timeStr || !/^\d{2}:\d{2}$/.test(timeStr)) return null
  const [hStr, mStr] = timeStr.split(':')
  const h = Number(hStr)
  const m = Number(mStr)
  if (
    !Number.isInteger(h) ||
    !Number.isInteger(m) ||
    h < 0 ||
    h > 23 ||
    m < 0 ||
    m > 59
  ) {
    return null
  }
  return h * 60 + m
}

export function formatMinutesToTime(minutes: number): string {
  const clamped = Math.max(0, Math.min(23 * 60 + 59, Math.round(minutes)))
  const h = Math.floor(clamped / 60)
  const m = clamped % 60
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`
}

export function clampIntervalMinutes(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return 60
  return Math.max(5, Math.min(720, Math.round(value)))
}

export function getLocalDateKeyForUtcMs(
  utcMs: number,
  timezone: string,
  offsetMinutes: number,
): string {
  if (timezone) {
    try {
      const formatted = new Intl.DateTimeFormat('en-CA', {
        timeZone: timezone,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      }).format(new Date(utcMs))
      if (/^\d{4}-\d{2}-\d{2}$/.test(formatted)) {
        return formatted
      }
    } catch {
      // Fall back to fixed numeric offset below
    }
  }
  const shifted = new Date(utcMs + offsetMinutes * 60_000)
  const y = shifted.getUTCFullYear()
  const m = String(shifted.getUTCMonth() + 1).padStart(2, '0')
  const d = String(shifted.getUTCDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

function getTimeZoneWallClockParts(
  utcMs: number,
  timezone: string,
): { year: number; month: number; day: number; hour: number; minute: number } | null {
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: timezone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    }).formatToParts(new Date(utcMs))

    const map: Record<string, number> = {}
    for (const p of parts) {
      if (p.type !== 'literal') {
        map[p.type] = Number(p.value)
      }
    }
    if (
      !Number.isInteger(map.year) ||
      !Number.isInteger(map.month) ||
      !Number.isInteger(map.day) ||
      !Number.isInteger(map.hour) ||
      !Number.isInteger(map.minute)
    ) {
      return null
    }
    return {
      year: map.year,
      month: map.month,
      day: map.day,
      hour: map.hour === 24 ? 0 : map.hour,
      minute: map.minute,
    }
  } catch {
    return null
  }
}

/**
 * Converts a local (YYYY-MM-DD, HH:MM) wall-clock timestamp in `timezone`
 * (or fallback `offsetMinutes` if IANA zone is invalid) to UTC milliseconds.
 */
export function localDateTimeToUtcMs(
  dateStr: string,
  timeStr: string,
  timezone: string,
  offsetMinutes: number,
): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return null
  const totalMin = parseTimeToMinutes(timeStr)
  if (totalMin === null) return null

  const [year, month, day] = dateStr.split('-').map(Number)
  const hour = Math.floor(totalMin / 60)
  const minute = totalMin % 60
  const targetAsUtc = Date.UTC(year, month - 1, day, hour, minute, 0, 0)

  let candidate = targetAsUtc - offsetMinutes * 60_000
  if (timezone) {
    for (let pass = 0; pass < 2; pass += 1) {
      const actual = getTimeZoneWallClockParts(candidate, timezone)
      if (!actual) break
      const actualAsUtc = Date.UTC(
        actual.year,
        actual.month - 1,
        actual.day,
        actual.hour,
        actual.minute,
        0,
        0,
      )
      const diff = targetAsUtc - actualAsUtc
      if (diff === 0) break
      candidate += diff
    }
  }
  return candidate
}

export function sanitizeAffirmationCycleConfig(
  raw: unknown,
): AffirmationCycleConfigInput | null {
  if (!raw || typeof raw !== 'object') return null
  const obj = raw as Record<string, unknown>

  const startMin = parseTimeToMinutes(
    typeof obj.windowStart === 'string' ? obj.windowStart : '',
  )
  const endMin = parseTimeToMinutes(
    typeof obj.windowEnd === 'string' ? obj.windowEnd : '',
  )
  const validWindow = startMin !== null && endMin !== null && startMin < endMin

  const activeAffirmations: ActiveAffirmationConfigItem[] = []
  if (Array.isArray(obj.activeAffirmations)) {
    for (const item of obj.activeAffirmations) {
      if (!item || typeof item !== 'object') continue
      const rec = item as Record<string, unknown>
      if (typeof rec.id !== 'string' || typeof rec.text !== 'string') continue
      const text = rec.text.trim().slice(0, 320)
      if (!text) continue
      activeAffirmations.push({ id: rec.id.slice(0, 128), text })
      if (activeAffirmations.length >= 200) break
    }
  }

  const dateOverrides: DateOverrideConfigItem[] = []
  if (Array.isArray(obj.dateOverrides)) {
    for (const item of obj.dateOverrides) {
      if (!item || typeof item !== 'object') continue
      const rec = item as Record<string, unknown>
      if (
        typeof rec.id !== 'string' ||
        typeof rec.text !== 'string' ||
        typeof rec.scheduledDate !== 'string' ||
        !/^\d{4}-\d{2}-\d{2}$/.test(rec.scheduledDate) ||
        typeof rec.notifyTime !== 'string' ||
        parseTimeToMinutes(rec.notifyTime) === null
      ) {
        continue
      }
      const text = rec.text.trim().slice(0, 320)
      if (!text) continue
      dateOverrides.push({
        id: rec.id.slice(0, 128),
        text,
        scheduledDate: rec.scheduledDate,
        notifyTime: rec.notifyTime,
      })
      if (dateOverrides.length >= 200) break
    }
  }

  const timezone =
    typeof obj.timezone === 'string' && obj.timezone.trim()
      ? obj.timezone.trim().slice(0, 80)
      : 'UTC'
  const timezoneOffsetMinutes =
    typeof obj.timezoneOffsetMinutes === 'number' &&
    Number.isFinite(obj.timezoneOffsetMinutes)
      ? Math.max(-840, Math.min(840, Math.round(obj.timezoneOffsetMinutes)))
      : 0

  const cycleIndex =
    typeof obj.cycleIndex === 'number' &&
    Number.isInteger(obj.cycleIndex) &&
    obj.cycleIndex >= 0
      ? obj.cycleIndex
      : 0

  const lastScheduledDate =
    typeof obj.lastScheduledDate === 'string' &&
    /^\d{4}-\d{2}-\d{2}$/.test(obj.lastScheduledDate)
      ? obj.lastScheduledDate
      : ''

  return {
    notificationsEnabled: obj.notificationsEnabled !== false,
    affirmationsPaused: Boolean(obj.affirmationsPaused),
    windowStart: validWindow ? (obj.windowStart as string) : '08:00',
    windowEnd: validWindow ? (obj.windowEnd as string) : '22:00',
    intervalMinutes: clampIntervalMinutes(obj.intervalMinutes),
    timezone,
    timezoneOffsetMinutes,
    activeAffirmations,
    dateOverrides,
    cycleIndex,
    lastScheduledDate,
  }
}

export function buildServerDayAffirmationJobs(
  row: PushAffirmationConfigRow,
  dateStr: string,
  nowMs: number,
): { jobs: PushJobInput[]; nextCycleIndex: number } {
  const startMin = parseTimeToMinutes(row.window_start) ?? 8 * 60
  const endMin = parseTimeToMinutes(row.window_end) ?? 22 * 60
  const step = clampIntervalMinutes(row.interval_minutes)

  let activeAffirmations: ActiveAffirmationConfigItem[] = []
  let dateOverrides: DateOverrideConfigItem[] = []
  try {
    const parsedActive = JSON.parse(row.active_affirmations_json)
    if (Array.isArray(parsedActive)) {
      activeAffirmations = parsedActive
    }
  } catch {
    activeAffirmations = []
  }
  try {
    const parsedOverrides = JSON.parse(row.date_overrides_json)
    if (Array.isArray(parsedOverrides)) {
      dateOverrides = parsedOverrides
    }
  } catch {
    dateOverrides = []
  }

  const jobs: PushJobInput[] = []
  let cursor =
    activeAffirmations.length > 0
      ? ((row.cycle_index % activeAffirmations.length) +
          activeAffirmations.length) %
        activeAffirmations.length
      : 0

  if (activeAffirmations.length > 0 && startMin < endMin) {
    const affirmationExpiryMs = Math.min(
      15 * 60_000,
      Math.max(3 * 60_000, step * 60_000),
    )
    let slotCount = 0
    for (
      let m = startMin;
      m <= endMin && slotCount < MAX_SLOTS_PER_DAY;
      m += step
    ) {
      slotCount += 1
      const timeStr = formatMinutesToTime(m)
      const triggerAtMs = localDateTimeToUtcMs(
        dateStr,
        timeStr,
        row.timezone,
        row.timezone_offset_minutes,
      )
      if (triggerAtMs === null) continue
      // Skip already-passed slots cleanly so a delayed cron never bursts stale morning slots
      if (triggerAtMs < nowMs - 5 * 60_000) {
        continue
      }
      const aff = activeAffirmations[cursor]
      cursor = (cursor + 1) % activeAffirmations.length
      jobs.push({
        jobId: `aff:${dateStr}:${timeStr}:${aff.id}`,
        kind: 'affirmation',
        itemId: aff.id,
        title: 'Daily Affirmation',
        body: aff.text,
        tag: `goalspace-affirmation-${dateStr}-${timeStr}-${aff.id}`,
        section: 'vision',
        triggerAtMs,
        expiresAtMs: triggerAtMs + affirmationExpiryMs,
      })
    }
  }

  for (const ov of dateOverrides) {
    if (ov.scheduledDate !== dateStr) continue
    const triggerAtMs = localDateTimeToUtcMs(
      dateStr,
      ov.notifyTime,
      row.timezone,
      row.timezone_offset_minutes,
    )
    if (triggerAtMs === null || triggerAtMs < nowMs - 5 * 60_000) continue
    jobs.push({
      jobId: `aff-override:${dateStr}:${ov.notifyTime}:${ov.id}`,
      kind: 'affirmation',
      itemId: ov.id,
      title: 'Daily Affirmation',
      body: ov.text,
      tag: `goalspace-affirmation-${dateStr}-${ov.notifyTime}-${ov.id}`,
      section: 'vision',
      triggerAtMs,
      expiresAtMs: triggerAtMs + 15 * 60_000,
    })
  }

  return {
    jobs: jobs.sort((a, b) => a.triggerAtMs - b.triggerAtMs),
    nextCycleIndex: activeAffirmations.length > 0 ? cursor : 0,
  }
}
