export type NavSection =
  | 'home'
  | 'planner'
  | 'tasks'
  | 'goals'
  | 'matrix'
  | 'reminders'
  | 'focus'
  | 'vision'
  | 'habits'
  | 'progress'
  | 'profile'
  | 'settings'

export type Theme = 'light' | 'dark'

export type ThemePreference = Theme | 'system'

export interface NavItem {
  id: NavSection
  label: string
  description: string
  group?: 'primary' | 'account'
}
