import type { NavItem } from '../types/navigation'

export const NAV_ITEMS: NavItem[] = [
  {
    id: 'home',
    label: 'Home',
    description: 'Your daily overview and quick workspace summary.',
    group: 'primary',
  },
  {
    id: 'planner',
    label: 'Daily Planner',
    description: 'Schedule your day with time blocks and track daily progress.',
    group: 'primary',
  },
  {
    id: 'tasks',
    label: 'Tasks',
    description: 'Organize and prioritize your actionable to-dos.',
    group: 'primary',
  },
  {
    id: 'goals',
    label: 'Goals',
    description: 'Define long-term milestones and track key outcomes.',
    group: 'primary',
  },
  {
    id: 'matrix',
    label: 'Eisenhower Matrix',
    description: 'Prioritize tasks by urgency and importance.',
    group: 'primary',
  },
  {
    id: 'reminders',
    label: 'Reminders',
    description: 'Stay on track with scheduled alerts for tasks and goals.',
    group: 'primary',
  },
  {
    id: 'focus',
    label: 'Focus',
    description: 'Dedicated space for distraction-free deep work.',
    group: 'primary',
  },
  {
    id: 'vision',
    label: 'Vision Board',
    description: 'Curate visual inspiration and personal daily affirmations.',
    group: 'primary',
  },
  {
    id: 'habits',
    label: 'Habits & Growth',
    description: 'Build daily and weekly habits and log personal milestones.',
    group: 'primary',
  },
  {
    id: 'progress',
    label: 'Progress',
    description: 'Review streaks, trends, and completed work over time.',
    group: 'primary',
  },
  {
    id: 'profile',
    label: 'Profile',
    description: 'Manage your personal identity and workspace targets.',
    group: 'account',
  },
  {
    id: 'settings',
    label: 'Settings',
    description: 'Customize appearance, notifications, and data backups.',
    group: 'account',
  },
]
