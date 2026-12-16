export type HabitScheduleType = 'daily' | 'weekly'

export type HabitFilter = 'all' | 'due-today' | 'completed-today'

export interface Habit {
  id: string
  name: string
  description: string
  scheduleType: HabitScheduleType
  daysOfWeek: number[]
  completedDates: string[]
  createdAt: string
}

export interface HabitDraft {
  name: string
  description: string
  scheduleType: HabitScheduleType
  daysOfWeek: number[]
}

export interface GrowthEntry {
  id: string
  title: string
  note: string
  date: string
  category: string
  createdAt: string
}

export interface GrowthEntryDraft {
  title: string
  note: string
  date: string
  category: string
}
