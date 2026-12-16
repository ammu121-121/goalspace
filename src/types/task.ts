export type TaskType = 'routine' | 'specific-day'

export type TaskPriority = 'high' | 'medium' | 'low'

export type TaskFilter = 'all' | 'pending' | 'completed'

export type TaskTypeFilter = 'all' | TaskType

export type EisenhowerQuadrant =
  | 'do-first'
  | 'schedule'
  | 'delegate'
  | 'eliminate'

export interface Task {
  id: string
  type: TaskType
  title: string
  description: string
  dueDate: string
  startDate?: string
  paused?: boolean
  priority: TaskPriority
  completed: boolean
  completedDates: string[]
  completedAt?: string
  createdAt: string
  startTime?: string
  durationMinutes?: number
  goalId?: string
  urgent?: boolean
  important?: boolean
}

export interface TaskDraft {
  type?: TaskType
  title: string
  description: string
  dueDate: string
  startDate?: string
  paused?: boolean
  priority: TaskPriority
  startTime?: string
  durationMinutes?: number
  goalId?: string
}
