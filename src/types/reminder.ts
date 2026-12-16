export type ReminderTargetType = 'standalone' | 'task' | 'goal'

export type ReminderFilter = 'all' | 'upcoming' | 'overdue' | 'completed'

export interface Reminder {
  id: string
  targetType: ReminderTargetType
  targetId: string
  title?: string
  description?: string
  date: string
  time: string
  enabled: boolean
  completed: boolean
  completedAt?: string
  notifiedAt?: string
  createdAt: string
}

export interface ReminderDraft {
  targetType: ReminderTargetType
  targetId: string
  title?: string
  description?: string
  date: string
  time: string
  enabled: boolean
}
