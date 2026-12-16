import type { Habit } from '../types/habit'
import type { Task } from '../types/task'
import { getTodayDateString } from './date'
import { getLocalDateKeyFromIso, isValidDateKey } from './tasks'

export interface StreakDayPoint {
  date: string
  active: boolean
}

export interface StreakSummary {
  currentStreak: number
  longestStreak: number
  completedToday: boolean
  totalActiveDays: number
  lastActiveDate: string | null
  recentDays: StreakDayPoint[]
}

/**
 * Pure UTC calendar-day stepping avoids DST 23h/25h edge cases when
 * walking consecutive YYYY-MM-DD strings across months, years, or timezones.
 */
export function shiftCalendarDate(dateString: string, offset: number): string {
  const [year, month, day] = dateString.split('-').map(Number)
  if (!year || !month || !day) return getTodayDateString()
  const utc = new Date(Date.UTC(year, month - 1, day + offset))
  const nextYear = utc.getUTCFullYear()
  const nextMonth = String(utc.getUTCMonth() + 1).padStart(2, '0')
  const nextDay = String(utc.getUTCDate()).padStart(2, '0')
  return `${nextYear}-${nextMonth}-${nextDay}`
}

export function getCompletedActivityDateSet(
  tasks: Task[],
  habits: Habit[],
  maxDate: string = getTodayDateString(),
): Set<string> {
  const activeDates = new Set<string>()

  const addIfEligible = (dateKey: string | null | undefined) => {
    if (!dateKey || !isValidDateKey(dateKey)) return
    if (dateKey <= maxDate) {
      activeDates.add(dateKey)
    }
  }

  for (const habit of habits) {
    for (const dateKey of habit.completedDates) {
      addIfEligible(dateKey)
    }
  }

  for (const task of tasks) {
    for (const dateKey of task.completedDates) {
      addIfEligible(dateKey)
    }

    if (
      task.type === 'specific-day' &&
      task.completed &&
      task.completedDates.length === 0
    ) {
      const fallbackDate =
        getLocalDateKeyFromIso(task.completedAt) ??
        (isValidDateKey(task.dueDate) ? task.dueDate : null) ??
        getLocalDateKeyFromIso(task.createdAt)
      addIfEligible(fallbackDate)
    }
  }

  return activeDates
}

/**
 * Calculates LeetCode-style consecutive-day activity streak:
 * - A calendar day counts when >= 1 task OR >= 1 habit was completed.
 * - Opening the app does not increment the streak.
 * - If today is completed, current streak includes today and walks backward.
 * - If today is not yet completed, current streak stays alive if yesterday was active
 *   (and resets to 0 once yesterday has also been missed).
 */
export function calculateActivityStreak(
  tasks: Task[],
  habits: Habit[],
  todayStr: string = getTodayDateString(),
): StreakSummary {
  const activeDates = getCompletedActivityDateSet(tasks, habits, todayStr)
  const sortedDates = [...activeDates].sort()
  const completedToday = activeDates.has(todayStr)
  const yesterday = shiftCalendarDate(todayStr, -1)

  let currentStreak = 0
  let cursor = completedToday ? todayStr : yesterday
  while (activeDates.has(cursor)) {
    currentStreak += 1
    cursor = shiftCalendarDate(cursor, -1)
  }

  let longestStreak = 0
  let run = 0
  for (let i = 0; i < sortedDates.length; i += 1) {
    if (
      i > 0 &&
      sortedDates[i] === shiftCalendarDate(sortedDates[i - 1], 1)
    ) {
      run += 1
    } else {
      run = 1
    }
    if (run > longestStreak) {
      longestStreak = run
    }
  }

  const recentDays: StreakDayPoint[] = []
  for (let offset = -6; offset <= 0; offset += 1) {
    const date = shiftCalendarDate(todayStr, offset)
    recentDays.push({
      date,
      active: activeDates.has(date),
    })
  }

  return {
    currentStreak,
    longestStreak,
    completedToday,
    totalActiveDays: sortedDates.length,
    lastActiveDate:
      sortedDates.length > 0 ? sortedDates[sortedDates.length - 1] : null,
    recentDays,
  }
}
