import type { Habit } from '../types/habit'
import { addDays, getTodayDateString } from './date'

export const WEEKDAY_OPTIONS: { day: number; short: string; label: string }[] = [
  { day: 0, short: 'Sun', label: 'Sunday' },
  { day: 1, short: 'Mon', label: 'Monday' },
  { day: 2, short: 'Tue', label: 'Tuesday' },
  { day: 3, short: 'Wed', label: 'Wednesday' },
  { day: 4, short: 'Thu', label: 'Thursday' },
  { day: 5, short: 'Fri', label: 'Friday' },
  { day: 6, short: 'Sat', label: 'Saturday' },
]

export function getDayOfWeek(dateString: string): number | null {
  const [year, month, day] = dateString.split('-').map(Number)
  if (!year || !month || !day) return null
  return new Date(year, month - 1, day).getDay()
}

export function getLocalDateFromIso(isoString: string): string {
  const date = new Date(isoString)
  if (Number.isNaN(date.getTime())) return getTodayDateString()
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

export function isHabitScheduledOnDate(
  habit: Habit,
  dateString: string,
): boolean {
  if (habit.scheduleType === 'daily') return true
  const weekday = getDayOfWeek(dateString)
  if (weekday === null) return false
  return habit.daysOfWeek.includes(weekday)
}

export function formatHabitSchedule(habit: Habit): string {
  if (habit.scheduleType === 'daily') return 'Daily'
  const sorted = [...habit.daysOfWeek].sort((a, b) => a - b)
  if (sorted.length === 0) return 'Weekly'
  return sorted
    .map((d) => WEEKDAY_OPTIONS.find((w) => w.day === d)?.short ?? '')
    .filter(Boolean)
    .join(', ')
}

export function getHabitStats(
  habit: Habit,
  todayStr: string = getTodayDateString(),
): {
  currentStreak: number
  bestStreak: number
  consistencyPercent: number
  totalCompletions: number
  completedToday: boolean
  scheduledToday: boolean
} {
  const completedSet = new Set(habit.completedDates)
  const completedToday = completedSet.has(todayStr)
  const scheduledToday = isHabitScheduledOnDate(habit, todayStr)

  const createdDate = getLocalDateFromIso(habit.createdAt)
  const earliestCompleted =
    habit.completedDates.length > 0
      ? [...habit.completedDates].sort()[0]
      : todayStr
  const earliestDate =
    createdDate < earliestCompleted ? createdDate : earliestCompleted

  // Current streak: walk backwards from todayStr; unscheduled days do not break streak.
  // If today is scheduled and not yet completed, keep checking earlier scheduled days.
  let currentStreak = 0
  let cursor = todayStr
  for (let i = 0; i < 3650; i += 1) {
    if (cursor < earliestDate && !completedSet.has(cursor)) break

    const scheduled = isHabitScheduledOnDate(habit, cursor)
    const completed = completedSet.has(cursor)

    if (scheduled) {
      if (completed) {
        currentStreak += 1
      } else if (cursor !== todayStr) {
        break
      }
    } else if (completed) {
      currentStreak += 1
    }

    cursor = addDays(cursor, -1)
  }

  // Best streak: walk forward from earliestDate to todayStr
  let bestStreak = 0
  let running = 0
  let forward = earliestDate
  for (let i = 0; i < 3650; i += 1) {
    if (forward > todayStr) break

    const scheduled = isHabitScheduledOnDate(habit, forward)
    const completed = completedSet.has(forward)

    if (scheduled) {
      if (completed) {
        running += 1
        if (running > bestStreak) bestStreak = running
      } else if (forward !== todayStr) {
        running = 0
      }
    } else if (completed) {
      running += 1
      if (running > bestStreak) bestStreak = running
    }

    forward = addDays(forward, 1)
  }

  // 30-day consistency (bounded by habit creation date so new habits start fair)
  const thirtyDaysAgo = addDays(todayStr, -29)
  const windowStart =
    createdDate > thirtyDaysAgo && createdDate <= todayStr
      ? createdDate
      : thirtyDaysAgo

  let scheduledInWindow = 0
  let completedInWindow = 0
  let windowCursor = windowStart
  for (let i = 0; i < 31; i += 1) {
    if (windowCursor > todayStr) break
    if (isHabitScheduledOnDate(habit, windowCursor)) {
      scheduledInWindow += 1
      if (completedSet.has(windowCursor)) {
        completedInWindow += 1
      }
    }
    windowCursor = addDays(windowCursor, 1)
  }

  const consistencyPercent =
    scheduledInWindow === 0
      ? 0
      : Math.round((completedInWindow / scheduledInWindow) * 100)

  return {
    currentStreak,
    bestStreak,
    consistencyPercent,
    totalCompletions: habit.completedDates.length,
    completedToday,
    scheduledToday,
  }
}

export function getRecentDates(
  count: number,
  endDateStr: string = getTodayDateString(),
): string[] {
  const dates: string[] = []
  for (let i = count - 1; i >= 0; i -= 1) {
    dates.push(addDays(endDateStr, -i))
  }
  return dates
}
