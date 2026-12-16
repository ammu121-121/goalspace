import type { FocusSession } from '../types/focus'
import type { Habit } from '../types/habit'
import type { Task } from '../types/task'
import { isHabitScheduledOnDate } from './habits'
import {
  getLocalDateKeyFromIso,
  isTaskCompletedOnDate,
  isTaskScheduledOnDate,
} from './tasks'

export interface DayAnalytics {
  date: string
  tasksTotal: number
  tasksCompleted: number
  tasksPending: number
  taskPercent: number
  habitsScheduled: number
  habitsCompleted: number
  habitPercent: number
  focusMinutes: number
  focusSessions: number
}

export interface PeriodAnalytics {
  dates: string[]
  days: DayAnalytics[]
  tasksTotal: number
  tasksCompleted: number
  tasksPending: number
  taskPercent: number
  habitsScheduled: number
  habitsCompleted: number
  habitPercent: number
  focusMinutes: number
  focusSessions: number
}

export function computeDayAnalytics(
  dateKey: string,
  tasks: Task[],
  habits: Habit[],
  focusHistory: FocusSession[],
): DayAnalytics {
  const scheduledTasks = tasks.filter((t) => isTaskScheduledOnDate(t, dateKey))
  const completedTasks = scheduledTasks.filter((t) =>
    isTaskCompletedOnDate(t, dateKey),
  ).length
  const tasksTotal = scheduledTasks.length
  const tasksPending = tasksTotal - completedTasks
  const taskPercent =
    tasksTotal === 0 ? 0 : Math.round((completedTasks / tasksTotal) * 100)

  const scheduledHabits = habits.filter((h) => {
    if (h.completedDates.includes(dateKey)) return true
    const createdDate = getLocalDateKeyFromIso(h.createdAt)
    if (createdDate && dateKey < createdDate) return false
    return isHabitScheduledOnDate(h, dateKey)
  })
  const completedHabits = scheduledHabits.filter((h) =>
    h.completedDates.includes(dateKey),
  ).length
  const habitsScheduled = scheduledHabits.length
  const habitPercent =
    habitsScheduled === 0
      ? 0
      : Math.round((completedHabits / habitsScheduled) * 100)

  const daySessions = focusHistory.filter(
    (s) => getLocalDateKeyFromIso(s.completedAt) === dateKey,
  )
  const focusMinutes = daySessions.reduce(
    (sum, s) => sum + s.durationMinutes,
    0,
  )

  return {
    date: dateKey,
    tasksTotal,
    tasksCompleted: completedTasks,
    tasksPending,
    taskPercent,
    habitsScheduled,
    habitsCompleted: completedHabits,
    habitPercent,
    focusMinutes,
    focusSessions: daySessions.length,
  }
}

export function computePeriodAnalytics(
  dates: string[],
  tasks: Task[],
  habits: Habit[],
  focusHistory: FocusSession[],
): PeriodAnalytics {
  const days = dates.map((d) =>
    computeDayAnalytics(d, tasks, habits, focusHistory),
  )

  const tasksTotal = days.reduce((sum, d) => sum + d.tasksTotal, 0)
  const tasksCompleted = days.reduce((sum, d) => sum + d.tasksCompleted, 0)
  const tasksPending = tasksTotal - tasksCompleted
  const taskPercent =
    tasksTotal === 0 ? 0 : Math.round((tasksCompleted / tasksTotal) * 100)

  const habitsScheduled = days.reduce((sum, d) => sum + d.habitsScheduled, 0)
  const habitsCompleted = days.reduce((sum, d) => sum + d.habitsCompleted, 0)
  const habitPercent =
    habitsScheduled === 0
      ? 0
      : Math.round((habitsCompleted / habitsScheduled) * 100)

  const focusMinutes = days.reduce((sum, d) => sum + d.focusMinutes, 0)
  const focusSessions = days.reduce((sum, d) => sum + d.focusSessions, 0)

  return {
    dates,
    days,
    tasksTotal,
    tasksCompleted,
    tasksPending,
    taskPercent,
    habitsScheduled,
    habitsCompleted,
    habitPercent,
    focusMinutes,
    focusSessions,
  }
}
