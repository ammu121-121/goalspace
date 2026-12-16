export type FocusMode = 'focus' | 'short-break' | 'long-break'

export type FocusTimerStatus = 'idle' | 'running' | 'paused'

export type FocusTargetType = 'none' | 'task' | 'goal'

export interface FocusSettings {
  focusMinutes: number
  shortBreakMinutes: number
  longBreakMinutes: number
  longBreakInterval: number
}

export interface FocusTimerState {
  mode: FocusMode
  status: FocusTimerStatus
  durationSeconds: number
  remainingSeconds: number
  endTimeMs: number | null
  completedFocusInCycle: number
  targetType: FocusTargetType
  targetId: string
}

export interface FocusSession {
  id: string
  durationMinutes: number
  completedAt: string
  targetType: FocusTargetType
  targetId?: string
  targetTitle?: string
}
