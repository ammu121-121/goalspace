export type GoalStatus = 'active' | 'completed' | 'paused'

export type GoalStatusFilter = 'all' | GoalStatus

export interface Milestone {
  id: string
  title: string
  completed: boolean
}

export interface Goal {
  id: string
  title: string
  description: string
  category: string
  targetDate: string
  status: GoalStatus
  milestones: Milestone[]
  createdAt: string
}

export interface GoalDraft {
  title: string
  description: string
  category: string
  targetDate: string
  status: GoalStatus
}
