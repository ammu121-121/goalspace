import type { Task } from '../types/task'
import { getTodayDateString } from './date'

const DATE_KEY_PATTERN = /^\d{4}-\d{2}-\d{2}$/

export function isValidDateKey(value: string): boolean {
  if (!DATE_KEY_PATTERN.test(value)) return false
  const [year, month, day] = value.split('-').map(Number)
  const date = new Date(year, month - 1, day)
  return (
    date.getFullYear() === year &&
    date.getMonth() === month - 1 &&
    date.getDate() === day
  )
}

export function normalizeCompletedDates(dates: string[]): string[] {
  const unique = new Set<string>()
  for (const d of dates) {
    if (isValidDateKey(d)) {
      unique.add(d)
    }
  }
  return Array.from(unique).sort()
}

export function getLocalDateKeyFromIso(isoString?: string): string | null {
  if (!isoString) return null
  const parsed = new Date(isoString)
  if (Number.isNaN(parsed.getTime())) return null
  const year = parsed.getFullYear()
  const month = String(parsed.getMonth() + 1).padStart(2, '0')
  const day = String(parsed.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

export function getRoutineStartDate(task: Task): string {
  if (task.startDate && isValidDateKey(task.startDate)) {
    return task.startDate
  }
  return getLocalDateKeyFromIso(task.createdAt) ?? getTodayDateString()
}

export function isTaskScheduledOnDate(
  task: Task,
  dateString: string,
): boolean {
  if (task.type === 'routine') {
    if (task.completedDates.includes(dateString)) {
      return true
    }
    if (task.paused) {
      return false
    }
    return dateString >= getRoutineStartDate(task)
  }
  return task.dueDate === dateString
}

export function isTaskCompletedOnDate(
  task: Task,
  dateString: string,
): boolean {
  if (task.type === 'routine') {
    return task.completedDates.includes(dateString)
  }
  if (!task.completed) return false
  if (task.completedDates.length > 0) {
    return task.completedDates.includes(dateString)
  }
  return task.dueDate === dateString
}

export function isTaskCompleted(
  task: Task,
  referenceDate: string = getTodayDateString(),
): boolean {
  if (task.type === 'routine') {
    return task.completedDates.includes(referenceDate)
  }
  return task.completed
}

export function isTaskOverdue(
  task: Task,
  todayStr: string = getTodayDateString(),
): boolean {
  return (
    task.type === 'specific-day' &&
    !task.completed &&
    Boolean(task.dueDate) &&
    task.dueDate < todayStr
  )
}

export function toggleTaskCompletionForDate(
  task: Task,
  dateString?: string,
): Task {
  const today = getTodayDateString()

  if (task.type === 'routine') {
    const targetDate =
      dateString && isValidDateKey(dateString) ? dateString : today
    const alreadyDone = task.completedDates.includes(targetDate)
    const nextCompletedDates = alreadyDone
      ? task.completedDates.filter((d) => d !== targetDate)
      : normalizeCompletedDates([...task.completedDates, targetDate])

    return {
      ...task,
      completedDates: nextCompletedDates,
      completed: nextCompletedDates.includes(today),
      completedAt:
        !alreadyDone && targetDate === today
          ? new Date().toISOString()
          : alreadyDone && targetDate === today
            ? undefined
            : task.completedAt,
    }
  }

  // Specific-day (one-time) task
  const targetDate =
    dateString && isValidDateKey(dateString)
      ? dateString
      : task.dueDate && isValidDateKey(task.dueDate)
        ? task.dueDate
        : today

  const isDoneOnDate = isTaskCompletedOnDate(task, targetDate)
  const shouldUncomplete =
    task.completed &&
    (isDoneOnDate || !task.dueDate || targetDate === task.dueDate)

  if (shouldUncomplete) {
    const nextDates = task.completedDates.filter(
      (d) => d !== targetDate && d !== task.dueDate,
    )
    return {
      ...task,
      completed: false,
      completedDates: nextDates,
      completedAt: undefined,
    }
  }

  return {
    ...task,
    completed: true,
    completedDates: normalizeCompletedDates([
      ...task.completedDates,
      targetDate,
    ]),
    completedAt: new Date().toISOString(),
  }
}

export function getDayTaskProgress(
  tasks: Task[],
  dateString: string,
): {
  total: number
  completed: number
  percent: number
  totalMinutes: number
} {
  const scheduled = tasks.filter((task) =>
    isTaskScheduledOnDate(task, dateString),
  )
  const completed = scheduled.filter((task) =>
    isTaskCompletedOnDate(task, dateString),
  ).length
  const total = scheduled.length
  const percent = total === 0 ? 0 : Math.round((completed / total) * 100)
  const totalMinutes = scheduled.reduce(
    (sum, task) => sum + (task.durationMinutes ?? 0),
    0,
  )

  return { total, completed, percent, totalMinutes }
}
