import type {
  Affirmation,
  AffirmationSettings,
  DailyAffirmationSchedule,
  ScheduledAffirmationSlot,
} from '../types/vision'
import { addDays, getTodayDateString, parseLocalDateTime } from './date'
import { getLocalDateKeyFromIso } from './tasks'

export const DEFAULT_AFFIRMATION_INTERVAL_MINUTES = 60
export const MIN_AFFIRMATION_INTERVAL_MINUTES = 5
export const MAX_AFFIRMATION_INTERVAL_MINUTES = 720

export const DEFAULT_AFFIRMATION_SETTINGS: AffirmationSettings = {
  notificationsPaused: false,
  windowStart: '08:00',
  windowEnd: '22:00',
  intervalMinutes: DEFAULT_AFFIRMATION_INTERVAL_MINUTES,
}

const CATCH_UP_GRACE_MINUTES = 15
const MAX_SLOTS_PER_DAY = 200

export function parseTimeToMinutes(timeStr?: string): number | null {
  if (!timeStr || !/^\d{2}:\d{2}$/.test(timeStr)) return null
  const [hoursStr, minutesStr] = timeStr.split(':')
  const hours = Number(hoursStr)
  const minutes = Number(minutesStr)
  if (
    !Number.isInteger(hours) ||
    !Number.isInteger(minutes) ||
    hours < 0 ||
    hours > 23 ||
    minutes < 0 ||
    minutes > 59
  ) {
    return null
  }
  return hours * 60 + minutes
}

export function formatMinutesToTime(minutes: number): string {
  const clamped = Math.max(0, Math.min(23 * 60 + 59, Math.round(minutes)))
  const hours = Math.floor(clamped / 60)
  const mins = clamped % 60
  return `${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}`
}

export function normalizeAffirmationInterval(value?: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return DEFAULT_AFFIRMATION_INTERVAL_MINUTES
  }
  return Math.max(
    MIN_AFFIRMATION_INTERVAL_MINUTES,
    Math.min(MAX_AFFIRMATION_INTERVAL_MINUTES, Math.round(value)),
  )
}

export function isValidAffirmationWindow(start: string, end: string): boolean {
  const startMin = parseTimeToMinutes(start)
  const endMin = parseTimeToMinutes(end)
  return startMin !== null && endMin !== null && startMin < endMin
}

export function normalizeAffirmationWindow(
  settings: AffirmationSettings,
): { windowStart: string; windowEnd: string; intervalMinutes: number } {
  const intervalMinutes = normalizeAffirmationInterval(settings.intervalMinutes)
  if (isValidAffirmationWindow(settings.windowStart, settings.windowEnd)) {
    return {
      windowStart: settings.windowStart,
      windowEnd: settings.windowEnd,
      intervalMinutes,
    }
  }
  return {
    windowStart: DEFAULT_AFFIRMATION_SETTINGS.windowStart,
    windowEnd: DEFAULT_AFFIRMATION_SETTINGS.windowEnd,
    intervalMinutes,
  }
}

export function formatIntervalLabel(minutes: number): string {
  const safe = normalizeAffirmationInterval(minutes)
  if (safe < 60) return `${safe}m`
  const hours = Math.floor(safe / 60)
  const rem = safe % 60
  return rem === 0 ? `${hours}h` : `${hours}h ${rem}m`
}

export function isAffirmationDateOverride(affirmation: Affirmation): boolean {
  return affirmation.scheduleMode === 'specific-date'
}

export function isAffirmationActive(affirmation: Affirmation): boolean {
  return !affirmation.paused
}

export function getSlotKey(
  slot: Pick<ScheduledAffirmationSlot, 'time' | 'affirmationId'>,
): string {
  return `${slot.time}:${slot.affirmationId}`
}

/**
 * Deterministic ordering for continuous cycle rotation: oldest-created first.
 */
export function getActiveDailyCycleAffirmations(
  affirmations: Affirmation[],
): Affirmation[] {
  return affirmations
    .filter((a) => !a.paused && !isAffirmationDateOverride(a))
    .sort((a, b) => {
      if (a.createdAt !== b.createdAt) {
        return a.createdAt.localeCompare(b.createdAt)
      }
      return a.id.localeCompare(b.id)
    })
}

export function getDateOverrideAffirmationsForDate(
  affirmations: Affirmation[],
  dateString: string,
): Affirmation[] {
  return affirmations
    .filter(
      (a) =>
        !a.paused &&
        isAffirmationDateOverride(a) &&
        a.scheduledDate === dateString,
    )
    .sort((a, b) => {
      const timeA = a.notifyTime || '99:99'
      const timeB = b.notifyTime || '99:99'
      if (timeA !== timeB) return timeA.localeCompare(timeB)
      return a.createdAt.localeCompare(b.createdAt)
    })
}

export function getEligibleAffirmationsForDate(
  affirmations: Affirmation[],
  dateString: string,
): Affirmation[] {
  return [
    ...getDateOverrideAffirmationsForDate(affirmations, dateString),
    ...getActiveDailyCycleAffirmations(affirmations),
  ]
}

export function getAffirmationsForDate(
  affirmations: Affirmation[],
  dateString: string,
): Affirmation[] {
  return getEligibleAffirmationsForDate(affirmations, dateString)
}

export function getDailyAffirmation(
  affirmations: Affirmation[],
  dateString: string,
): Affirmation | null {
  const scheduled = getAffirmationsForDate(affirmations, dateString)
  return scheduled.length > 0 ? scheduled[0] : null
}

export function buildDailyCycleTimes(
  startMin: number,
  endMin: number,
  intervalMinutes: number,
): string[] {
  const step = normalizeAffirmationInterval(intervalMinutes)
  const times: string[] = []
  for (
    let m = startMin;
    m <= endMin && times.length < MAX_SLOTS_PER_DAY;
    m += step
  ) {
    times.push(formatMinutesToTime(m))
  }
  return times
}

export function wasAffirmationDeliveredOnDate(
  affirmation: Affirmation,
  dateString: string,
): boolean {
  if (affirmation.notifiedDate === dateString) return true
  return getLocalDateKeyFromIso(affirmation.notifiedAt) === dateString
}

export interface SyncScheduleOptions {
  nowMinutes?: number
  startCycleIndex?: number
  forceRebuild?: boolean
}

function getDeliveredSlotsSignature(
  schedule: DailyAffirmationSchedule | null,
): Set<string> {
  const keys = new Set<string>()
  if (!schedule) return keys
  for (const s of schedule.slots) {
    if (s.status === 'delivered') {
      keys.add(`${s.time}:${s.affirmationId}`)
    }
  }
  return keys
}

/**
 * Generates or synchronizes a day's affirmation schedule using a continuous cycle:
 * - Active daily affirmations repeat one by one (`[0, 1, ..., N-1, 0, 1, ...]`)
 *   at fixed `intervalMinutes` intervals inside `[windowStart, windowEnd]`.
 * - Tracks `startCycleIndex` and `nextCycleIndex` so tomorrow resumes seamlessly
 *   after today's last affirmation without resetting or repeating only one item.
 * - Date-specific affirmations appear ONLY on their assigned `scheduledDate`.
 * - Preserves already-delivered slots on the same day while cleanly rebuilding
 *   upcoming slots when affirmations or window/gap settings change.
 */
export function syncDailyAffirmationSchedule(
  currentSchedule: DailyAffirmationSchedule | null,
  affirmations: Affirmation[],
  settings: AffirmationSettings,
  dateStr: string = getTodayDateString(),
  options: SyncScheduleOptions = {},
): DailyAffirmationSchedule {
  const { windowStart, windowEnd, intervalMinutes } =
    normalizeAffirmationWindow(settings)
  const windowStartMin = parseTimeToMinutes(windowStart) ?? 8 * 60
  const windowEndMin = parseTimeToMinutes(windowEnd) ?? 22 * 60

  const dailyCycle = getActiveDailyCycleAffirmations(affirmations)
  const overrides = getDateOverrideAffirmationsForDate(affirmations, dateStr)

  const isSameDay = Boolean(currentSchedule && currentSchedule.date === dateStr)
  const rawStartIndex =
    options.startCycleIndex ??
    (isSameDay ? currentSchedule?.startCycleIndex : undefined) ??
    0
  const safeStartCycleIndex =
    dailyCycle.length > 0
      ? ((rawStartIndex % dailyCycle.length) + dailyCycle.length) %
        dailyCycle.length
      : 0

  const settingsChanged = Boolean(
    currentSchedule &&
      (currentSchedule.windowStart !== windowStart ||
        currentSchedule.windowEnd !== windowEnd ||
        normalizeAffirmationInterval(currentSchedule.intervalMinutes) !==
          intervalMinutes),
  )

  const preservedSlots: ScheduledAffirmationSlot[] = []
  const deliveredKeys = new Set<string>()
  const missedPastKeys = new Set<string>()
  const pastOverrideDeliveredIds = new Set<string>()

  if (isSameDay && currentSchedule) {
    for (const slot of currentSchedule.slots) {
      const slotMin = parseTimeToMinutes(slot.time)
      if (slot.status === 'delivered') {
        preservedSlots.push(slot)
        deliveredKeys.add(getSlotKey(slot))
        if (slot.source === 'date-override') {
          pastOverrideDeliveredIds.add(slot.affirmationId)
        }
      } else if (
        !options.forceRebuild &&
        !settingsChanged &&
        slot.status === 'missed' &&
        (options.nowMinutes === undefined ||
          (slotMin !== null && slotMin < options.nowMinutes))
      ) {
        preservedSlots.push(slot)
        missedPastKeys.add(getSlotKey(slot))
      }
    }
  }

  // If same day, settings unchanged, and active affirmations & overrides match remaining pending slots, keep verbatim
  if (
    isSameDay &&
    currentSchedule &&
    !settingsChanged &&
    !options.forceRebuild
  ) {
    const gridTimes = buildDailyCycleTimes(
      windowStartMin,
      windowEndMin,
      intervalMinutes,
    )
    const activeDailyIds = new Set(dailyCycle.map((a) => a.id))
    const activeOverrideById = new Map(overrides.map((a) => [a.id, a]))

    const existingCycleSlots = currentSchedule.slots.filter(
      (s) => s.source === 'daily-rotation',
    )
    const existingOverrideSlots = currentSchedule.slots.filter(
      (s) => s.source === 'date-override',
    )

    const allExistingCycleIdsValid = existingCycleSlots.every((s) =>
      activeDailyIds.has(s.affirmationId),
    )
    const existingDailySet = new Set(
      existingCycleSlots.map((s) => s.affirmationId),
    )
    const coversAllDaily =
      dailyCycle.length === 0
        ? existingCycleSlots.length === 0
        : gridTimes.length === 0 ||
          (existingCycleSlots.length > 0 &&
            dailyCycle.every(
              (a) =>
                existingDailySet.has(a.id) ||
                existingCycleSlots.length < dailyCycle.length,
            ))

    const existingOverridesMatch =
      existingOverrideSlots.every((s) => {
        const aff = activeOverrideById.get(s.affirmationId)
        if (!aff) return false
        const expectedTime = aff.notifyTime || windowStart
        return s.status === 'delivered' || s.time === expectedTime
      }) &&
      overrides.every((aff) =>
        existingOverrideSlots.some((s) => s.affirmationId === aff.id),
      )

    if (
      allExistingCycleIdsValid &&
      coversAllDaily &&
      existingOverridesMatch &&
      currentSchedule.nextCycleIndex !== undefined
    ) {
      // Check if an existing daily-rotation order is strictly consistent with continuous cycle
      const checkMin = options.nowMinutes ?? 0
      const pendingDailySlots = existingCycleSlots.filter(
        (s) => s.status === 'pending',
      )
      const hasAddedOrRemovedDaily =
        pendingDailySlots.length > 0 &&
        dailyCycle.length > 0 &&
        (() => {
          // Verify pending slots cover all active daily items in cycle order when possible
          const firstPending = pendingDailySlots[0]
          const idx = dailyCycle.findIndex(
            (a) => a.id === firstPending.affirmationId,
          )
          if (idx === -1) return true
          for (let i = 0; i < pendingDailySlots.length; i += 1) {
            const expectedAff = dailyCycle[(idx + i) % dailyCycle.length]
            if (pendingDailySlots[i].affirmationId !== expectedAff.id) {
              return true
            }
          }
          // Ensure no missing future grid slot
          const existingTimeSet = new Set(existingCycleSlots.map((s) => s.time))
          return gridTimes.some((t) => {
            const m = parseTimeToMinutes(t)
            return m !== null && m >= checkMin && !existingTimeSet.has(t)
          })
        })()

      if (
        !hasAddedOrRemovedDaily &&
        (dailyCycle.length === 0 || existingCycleSlots.length > 0)
      ) {
        return currentSchedule
      }
    }
  }

  const gridTimes = buildDailyCycleTimes(
    windowStartMin,
    windowEndMin,
    intervalMinutes,
  )
  const generatedSlots: ScheduledAffirmationSlot[] = [...preservedSlots]
  const deliveredTimesSet = new Set(
    preservedSlots
      .filter((s) => s.source === 'daily-rotation' && s.status === 'delivered')
      .map((s) => s.time),
  )

  let cursor = safeStartCycleIndex
  const nowMin = options.nowMinutes

  if (dailyCycle.length > 0) {
    // Advance cursor cleanly past already-delivered daily slots from earlier today
    const deliveredDailyCount = preservedSlots.filter(
      (s) => s.source === 'daily-rotation' && s.status === 'delivered',
    ).length
    cursor = (safeStartCycleIndex + deliveredDailyCount) % dailyCycle.length

    for (const timeStr of gridTimes) {
      const slotMin = parseTimeToMinutes(timeStr)
      if (slotMin === null) continue
      if (deliveredTimesSet.has(timeStr)) continue

      // On today's initial/rebuilt schedule, past grid times (< nowMin) are skipped
      // unless they were already preserved as delivered/missed earlier today.
      if (nowMin !== undefined && slotMin < nowMin) {
        continue
      }

      const aff = dailyCycle[cursor]
      const key = `${timeStr}:${aff.id}`
      if (!deliveredKeys.has(key) && !missedPastKeys.has(key)) {
        generatedSlots.push({
          affirmationId: aff.id,
          time: timeStr,
          source: 'daily-rotation',
          status: 'pending',
        })
      }
      cursor = (cursor + 1) % dailyCycle.length
    }
  }

  for (const overrideAff of overrides) {
    if (pastOverrideDeliveredIds.has(overrideAff.id)) continue
    const overrideTime = overrideAff.notifyTime || windowStart
    const overrideMin = parseTimeToMinutes(overrideTime)
    const key = `${overrideTime}:${overrideAff.id}`
    if (deliveredKeys.has(key) || missedPastKeys.has(key)) continue
    const isPastOverride = nowMin !== undefined && overrideMin !== null && overrideMin < nowMin
    generatedSlots.push({
      affirmationId: overrideAff.id,
      time: overrideTime,
      source: 'date-override',
      status: isPastOverride ? 'missed' : 'pending',
    })
  }

  // Deduplicate exact (time, affirmationId, source) keeping delivered > pending > missed
  const deduped = new Map<string, ScheduledAffirmationSlot>()
  const rank = { delivered: 3, pending: 2, missed: 1 } as const
  for (const slot of generatedSlots) {
    const k = `${slot.source}:${slot.time}:${slot.affirmationId}`
    const prev = deduped.get(k)
    if (!prev || rank[slot.status] > rank[prev.status]) {
      deduped.set(k, slot)
    }
  }

  const combinedSlots = [...deduped.values()].sort((a, b) => {
    if (a.time !== b.time) return a.time.localeCompare(b.time)
    if (a.source !== b.source) return a.source === 'date-override' ? -1 : 1
    return a.affirmationId.localeCompare(b.affirmationId)
  })

  // Ensure delivered keys signature reference stays clean (avoid unused helper warning)
  void getDeliveredSlotsSignature

  return {
    date: dateStr,
    windowStart,
    windowEnd,
    intervalMinutes,
    startCycleIndex: safeStartCycleIndex,
    nextCycleIndex: dailyCycle.length > 0 ? cursor : 0,
    slots: combinedSlots,
  }
}

export function areAffirmationSchedulesEqual(
  a: DailyAffirmationSchedule | null,
  b: DailyAffirmationSchedule | null,
): boolean {
  if (a === b) return true
  if (!a || !b) return false
  if (
    a.date !== b.date ||
    a.windowStart !== b.windowStart ||
    a.windowEnd !== b.windowEnd ||
    normalizeAffirmationInterval(a.intervalMinutes) !==
      normalizeAffirmationInterval(b.intervalMinutes) ||
    (a.startCycleIndex ?? 0) !== (b.startCycleIndex ?? 0) ||
    (a.nextCycleIndex ?? 0) !== (b.nextCycleIndex ?? 0) ||
    a.slots.length !== b.slots.length
  ) {
    return false
  }
  for (let i = 0; i < a.slots.length; i += 1) {
    const sa = a.slots[i]
    const sb = b.slots[i]
    if (
      sa.affirmationId !== sb.affirmationId ||
      sa.time !== sb.time ||
      sa.source !== sb.source ||
      sa.status !== sb.status ||
      sa.deliveredAt !== sb.deliveredAt
    ) {
      return false
    }
  }
  return true
}

export interface DueAffirmationCheckResult {
  dueSlot: ScheduledAffirmationSlot | null
  dueAffirmation: Affirmation | null
  missedSlotKeys: string[]
}

export function evaluateAffirmationScheduleDue(
  schedule: DailyAffirmationSchedule,
  affirmations: Affirmation[],
  settings: AffirmationSettings,
  now: Date = new Date(),
  todayStr: string = getTodayDateString(),
  minDelayMs: number = 0,
): DueAffirmationCheckResult {
  if (schedule.date !== todayStr) {
    return {
      dueSlot: null,
      dueAffirmation: null,
      missedSlotKeys: [],
    }
  }

  const affById = new Map(affirmations.map((a) => [a.id, a]))
  const missedSlotKeys: string[] = []
  let dueSlot: ScheduledAffirmationSlot | null = null
  let dueAffirmation: Affirmation | null = null

  const sortedSlots = [...schedule.slots].sort((a, b) =>
    a.time.localeCompare(b.time),
  )

  for (const slot of sortedSlots) {
    if (slot.status !== 'pending') continue
    const aff = affById.get(slot.affirmationId)
    if (!aff || aff.paused) continue

    const slotDate = parseLocalDateTime(schedule.date, slot.time)
    if (!slotDate) continue

    const diffMs = now.getTime() - slotDate.getTime()
    if (diffMs < 0) continue

    if (diffMs > CATCH_UP_GRACE_MINUTES * 60_000) {
      missedSlotKeys.push(getSlotKey(slot))
      continue
    }

    if (slot.source === 'date-override' && !aff.notifyEnabled) {
      continue
    }

    // When Web Push is active, wait `minDelayMs` so the push worker delivers first
    // without racing the open tab.
    if (diffMs < minDelayMs) {
      continue
    }

    if (!settings.notificationsPaused && !dueSlot) {
      dueSlot = slot
      dueAffirmation = aff
    }
  }

  return {
    dueSlot,
    dueAffirmation,
    missedSlotKeys,
  }
}

export function isAffirmationSlotNotifiable(
  slot: ScheduledAffirmationSlot,
  affirmation: Affirmation,
  settings: AffirmationSettings,
): boolean {
  if (settings.notificationsPaused || affirmation.paused) return false
  if (slot.source === 'date-override') {
    return affirmation.notifyEnabled
  }
  return true
}

/**
 * Maintains a rolling multi-day affirmation schedule cache (today + next N days),
 * chaining `nextCycleIndex` sequentially from day to day so the continuous cycle
 * never resets to the same first affirmation.
 */
export function syncUpcomingAffirmationSchedules(
  existingCache: Record<string, DailyAffirmationSchedule>,
  todaySchedule: DailyAffirmationSchedule,
  affirmations: Affirmation[],
  settings: AffirmationSettings,
  todayStr: string = getTodayDateString(),
  daysAhead: number = 6,
  options?: { forceRebuild?: boolean },
): Record<string, DailyAffirmationSchedule> {
  const next: Record<string, DailyAffirmationSchedule> = {
    [todayStr]: todaySchedule,
  }

  let runningCycleIndex = todaySchedule.nextCycleIndex ?? 0

  for (let offset = 1; offset <= daysAhead; offset += 1) {
    const targetDate = addDays(todayStr, offset)
    const prevDaySchedule = options?.forceRebuild
      ? null
      : existingCache[targetDate] ?? null
    const daySched = syncDailyAffirmationSchedule(
      prevDaySchedule,
      affirmations,
      settings,
      targetDate,
      {
        startCycleIndex: runningCycleIndex,
        forceRebuild: options?.forceRebuild,
      },
    )
    next[targetDate] = daySched
    runningCycleIndex = daySched.nextCycleIndex ?? runningCycleIndex
  }

  return next
}

export function getCycleNextIndexForCurrentSchedule(
  schedule: DailyAffirmationSchedule,
  affirmations: Affirmation[],
  nowMinutes?: number,
): number {
  const dailyCycle = getActiveDailyCycleAffirmations(affirmations)
  if (dailyCycle.length === 0) return 0
  if (schedule.nextCycleIndex !== undefined) {
    return (
      ((schedule.nextCycleIndex % dailyCycle.length) + dailyCycle.length) %
      dailyCycle.length
    )
  }
  const pastOrDelivered = schedule.slots.filter((s) => {
    if (s.source !== 'daily-rotation') return false
    if (s.status === 'delivered') return true
    const m = parseTimeToMinutes(s.time)
    return nowMinutes !== undefined && m !== null && m < nowMinutes
  })
  if (pastOrDelivered.length === 0) return 0
  const last = pastOrDelivered[pastOrDelivered.length - 1]
  const idx = dailyCycle.findIndex((a) => a.id === last.affirmationId)
  return idx === -1 ? 0 : (idx + 1) % dailyCycle.length
}

export { getLocalDateKeyFromIso }
