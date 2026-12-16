import type {
  FocusMode,
  FocusSession,
  FocusSettings,
  FocusTimerState,
} from '../types/focus'
import type { Goal, Milestone } from '../types/goal'
import type { GrowthEntry, Habit } from '../types/habit'
import type { ThemePreference } from '../types/navigation'
import type { UserProfile } from '../types/profile'
import type { Reminder, ReminderTargetType } from '../types/reminder'
import type { Task, TaskType } from '../types/task'
import type {
  Affirmation,
  AffirmationScheduleMode,
  AffirmationSettings,
  DailyAffirmationSchedule,
  ScheduledAffirmationSlot,
  VisionItem,
} from '../types/vision'
import {
  DEFAULT_AFFIRMATION_SETTINGS,
  isValidAffirmationWindow,
  normalizeAffirmationInterval,
  parseTimeToMinutes,
} from './affirmation'
import { getTodayDateString } from './date'
import {
  getLocalDateKeyFromIso,
  isTaskCompleted,
  isValidDateKey,
  normalizeCompletedDates,
} from './tasks'

export const THEME_STORAGE_KEY = 'goalspace-theme'
export const NOTIFICATIONS_ENABLED_STORAGE_KEY =
  'goalspace-notifications-enabled'
export const PROFILE_STORAGE_KEY = 'goalspace-profile'
export const TASKS_STORAGE_KEY = 'goalspace-tasks'
export const GOALS_STORAGE_KEY = 'goalspace-goals'
export const REMINDERS_STORAGE_KEY = 'goalspace-reminders'
export const FOCUS_SETTINGS_STORAGE_KEY = 'goalspace-focus-settings'
export const FOCUS_TIMER_STORAGE_KEY = 'goalspace-focus-timer'
export const FOCUS_HISTORY_STORAGE_KEY = 'goalspace-focus-history'
export const VISION_ITEMS_STORAGE_KEY = 'goalspace-vision-items'
export const AFFIRMATIONS_STORAGE_KEY = 'goalspace-affirmations'
export const AFFIRMATION_SETTINGS_STORAGE_KEY =
  'goalspace-affirmation-settings'
export const AFFIRMATION_SCHEDULE_STORAGE_KEY =
  'goalspace-affirmation-schedule'
export const AFFIRMATION_UPCOMING_STORAGE_KEY =
  'goalspace-affirmation-upcoming'
export const HABITS_STORAGE_KEY = 'goalspace-habits'
export const GROWTH_ENTRIES_STORAGE_KEY = 'goalspace-growth-entries'

export const DEFAULT_PROFILE: UserProfile = {
  name: '',
  role: '',
  bio: '',
  dailyTaskTarget: 5,
  weeklyFocusHoursTarget: 10,
}

export const DEFAULT_FOCUS_SETTINGS: FocusSettings = {
  focusMinutes: 25,
  shortBreakMinutes: 5,
  longBreakMinutes: 15,
  longBreakInterval: 4,
}

export interface WorkspaceBackup {
  version: 1
  exportedAt: string
  themePreference: ThemePreference
  notificationsEnabled: boolean
  profile: UserProfile
  tasks: Task[]
  goals: Goal[]
  reminders: Reminder[]
  focusSettings: FocusSettings
  focusHistory: FocusSession[]
  visionItems: VisionItem[]
  affirmations: Affirmation[]
  affirmationSettings?: AffirmationSettings
  affirmationSchedule?: DailyAffirmationSchedule | null
  habits: Habit[]
  growthEntries: GrowthEntry[]
}

export function saveToStorage(key: string, value: unknown): boolean {
  if (typeof window === 'undefined') return false
  try {
    const serialized =
      typeof value === 'string' && key === THEME_STORAGE_KEY
        ? value
        : JSON.stringify(value)
    window.localStorage.setItem(key, serialized)
    return true
  } catch {
    return false
  }
}

export function loadThemePreference(): ThemePreference {
  if (typeof window === 'undefined') return 'system'
  try {
    const stored = window.localStorage.getItem(THEME_STORAGE_KEY)
    if (stored === 'light' || stored === 'dark' || stored === 'system') {
      return stored
    }
    return 'system'
  } catch {
    return 'system'
  }
}

export function loadNotificationsEnabled(): boolean {
  if (typeof window === 'undefined') return true
  try {
    const stored = window.localStorage.getItem(
      NOTIFICATIONS_ENABLED_STORAGE_KEY,
    )
    if (stored === null) return true
    return stored === 'true'
  } catch {
    return true
  }
}

function clampInt(value: unknown, min: number, max: number, fallback: number) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback
  return Math.min(max, Math.max(min, Math.round(value)))
}

function normalizeProfile(value: unknown): UserProfile {
  if (!value || typeof value !== 'object') return DEFAULT_PROFILE
  const obj = value as Record<string, unknown>
  return {
    name: typeof obj.name === 'string' ? obj.name : '',
    role: typeof obj.role === 'string' ? obj.role : '',
    bio: typeof obj.bio === 'string' ? obj.bio : '',
    dailyTaskTarget: clampInt(
      obj.dailyTaskTarget,
      1,
      50,
      DEFAULT_PROFILE.dailyTaskTarget,
    ),
    weeklyFocusHoursTarget: clampInt(
      obj.weeklyFocusHoursTarget,
      1,
      100,
      DEFAULT_PROFILE.weeklyFocusHoursTarget,
    ),
  }
}

export function loadProfile(): UserProfile {
  if (typeof window === 'undefined') return DEFAULT_PROFILE
  try {
    const raw = window.localStorage.getItem(PROFILE_STORAGE_KEY)
    if (!raw) return DEFAULT_PROFILE
    return normalizeProfile(JSON.parse(raw))
  } catch {
    return DEFAULT_PROFILE
  }
}

function normalizeTask(value: unknown): Task | null {
  if (!value || typeof value !== 'object') return null
  const item = value as Record<string, unknown>

  if (
    typeof item.id !== 'string' ||
    typeof item.title !== 'string' ||
    typeof item.description !== 'string' ||
    typeof item.dueDate !== 'string' ||
    (item.priority !== 'high' &&
      item.priority !== 'medium' &&
      item.priority !== 'low') ||
    typeof item.completed !== 'boolean' ||
    typeof item.createdAt !== 'string'
  ) {
    return null
  }

  if (
    (item.startTime !== undefined && typeof item.startTime !== 'string') ||
    (item.durationMinutes !== undefined &&
      typeof item.durationMinutes !== 'number') ||
    (item.goalId !== undefined && typeof item.goalId !== 'string') ||
    (item.urgent !== undefined && typeof item.urgent !== 'boolean') ||
    (item.important !== undefined && typeof item.important !== 'boolean') ||
    (item.completedAt !== undefined && typeof item.completedAt !== 'string') ||
    (item.startDate !== undefined && typeof item.startDate !== 'string') ||
    (item.paused !== undefined && typeof item.paused !== 'boolean')
  ) {
    return null
  }

  const type: TaskType =
    item.type === 'routine' || item.type === 'specific-day'
      ? item.type
      : 'specific-day'

  const rawCompletedDates = Array.isArray(item.completedDates)
    ? item.completedDates.filter((d): d is string => typeof d === 'string')
    : []
  let completedDates = normalizeCompletedDates(rawCompletedDates)

  // Migrate legacy completed one-time tasks that have no completedDates array yet
  if (type === 'specific-day' && item.completed && completedDates.length === 0) {
    const inferredDate =
      getLocalDateKeyFromIso(item.completedAt) ??
      (isValidDateKey(item.dueDate) ? item.dueDate : null) ??
      getLocalDateKeyFromIso(item.createdAt) ??
      getTodayDateString()
    completedDates = [inferredDate]
  }

  const today = getTodayDateString()
  const completed =
    type === 'routine' ? completedDates.includes(today) : item.completed

  return {
    id: item.id,
    type,
    title: item.title,
    description: item.description,
    dueDate: item.dueDate,
    startDate: item.startDate,
    paused: item.paused ?? false,
    priority: item.priority,
    completed,
    completedDates,
    completedAt: item.completedAt,
    createdAt: item.createdAt,
    startTime: item.startTime,
    durationMinutes: item.durationMinutes,
    goalId: item.goalId,
    urgent: item.urgent,
    important: item.important,
  }
}

function isValidMilestone(value: unknown): value is Milestone {
  if (!value || typeof value !== 'object') return false
  const item = value as Record<string, unknown>
  return (
    typeof item.id === 'string' &&
    typeof item.title === 'string' &&
    typeof item.completed === 'boolean'
  )
}

function isValidGoal(value: unknown): value is Goal {
  if (!value || typeof value !== 'object') return false
  const item = value as Record<string, unknown>
  return (
    typeof item.id === 'string' &&
    typeof item.title === 'string' &&
    typeof item.description === 'string' &&
    typeof item.category === 'string' &&
    typeof item.targetDate === 'string' &&
    (item.status === 'active' ||
      item.status === 'completed' ||
      item.status === 'paused') &&
    Array.isArray(item.milestones) &&
    item.milestones.every(isValidMilestone) &&
    typeof item.createdAt === 'string'
  )
}

function normalizeReminder(value: unknown): Reminder | null {
  if (!value || typeof value !== 'object') return null
  const item = value as Record<string, unknown>
  if (
    typeof item.id !== 'string' ||
    (item.targetType !== 'standalone' &&
      item.targetType !== 'task' &&
      item.targetType !== 'goal') ||
    typeof item.targetId !== 'string' ||
    typeof item.date !== 'string' ||
    typeof item.time !== 'string' ||
    typeof item.enabled !== 'boolean' ||
    typeof item.createdAt !== 'string'
  ) {
    return null
  }

  const targetType: ReminderTargetType = item.targetType
  const description =
    typeof item.description === 'string'
      ? item.description
      : typeof item.note === 'string'
        ? item.note
        : undefined

  return {
    id: item.id,
    targetType,
    targetId: item.targetId,
    title: typeof item.title === 'string' ? item.title : undefined,
    description,
    date: item.date,
    time: item.time,
    enabled: item.enabled,
    completed: typeof item.completed === 'boolean' ? item.completed : false,
    completedAt:
      typeof item.completedAt === 'string' ? item.completedAt : undefined,
    notifiedAt:
      typeof item.notifiedAt === 'string' ? item.notifiedAt : undefined,
    createdAt: item.createdAt,
  }
}

function isValidFocusSession(value: unknown): value is FocusSession {
  if (!value || typeof value !== 'object') return false
  const item = value as Record<string, unknown>
  return (
    typeof item.id === 'string' &&
    typeof item.durationMinutes === 'number' &&
    Number.isFinite(item.durationMinutes) &&
    typeof item.completedAt === 'string' &&
    (item.targetType === 'none' ||
      item.targetType === 'task' ||
      item.targetType === 'goal') &&
    (item.targetId === undefined || typeof item.targetId === 'string') &&
    (item.targetTitle === undefined || typeof item.targetTitle === 'string')
  )
}

function isValidVisionItem(value: unknown): value is VisionItem {
  if (!value || typeof value !== 'object') return false
  const item = value as Record<string, unknown>
  return (
    typeof item.id === 'string' &&
    typeof item.imageDataUrl === 'string' &&
    typeof item.caption === 'string' &&
    typeof item.description === 'string' &&
    typeof item.createdAt === 'string'
  )
}

function normalizeAffirmation(value: unknown): Affirmation | null {
  if (!value || typeof value !== 'object') return null
  const item = value as Record<string, unknown>
  if (
    typeof item.id !== 'string' ||
    typeof item.text !== 'string' ||
    typeof item.createdAt !== 'string'
  ) {
    return null
  }

  const scheduledDate =
    typeof item.scheduledDate === 'string' && isValidDateKey(item.scheduledDate)
      ? item.scheduledDate
      : getLocalDateKeyFromIso(item.createdAt) ?? getTodayDateString()

  const notifyEnabled =
    typeof item.notifyEnabled === 'boolean' ? item.notifyEnabled : false
  const notifyTime =
    typeof item.notifyTime === 'string' && parseTimeToMinutes(item.notifyTime) !== null
      ? item.notifyTime
      : undefined
  const notifiedAt =
    typeof item.notifiedAt === 'string' ? item.notifiedAt : undefined
  const notifiedDate =
    typeof item.notifiedDate === 'string' && isValidDateKey(item.notifiedDate)
      ? item.notifiedDate
      : getLocalDateKeyFromIso(notifiedAt) ?? undefined

  const today = getTodayDateString()
  const scheduleMode: AffirmationScheduleMode =
    item.scheduleMode === 'daily' || item.scheduleMode === 'specific-date'
      ? item.scheduleMode
      : notifyEnabled && notifyTime && scheduledDate >= today
        ? 'specific-date'
        : 'daily'

  const paused = typeof item.paused === 'boolean' ? item.paused : false

  return {
    id: item.id,
    text: item.text,
    scheduleMode,
    scheduledDate,
    paused,
    notifyEnabled: Boolean(notifyEnabled && notifyTime),
    notifyTime,
    notifiedAt,
    notifiedDate,
    createdAt: item.createdAt,
  }
}

export function normalizeAffirmationSettings(
  value: unknown,
): AffirmationSettings {
  if (!value || typeof value !== 'object') {
    return DEFAULT_AFFIRMATION_SETTINGS
  }
  const obj = value as Record<string, unknown>
  const notificationsPaused =
    typeof obj.notificationsPaused === 'boolean'
      ? obj.notificationsPaused
      : DEFAULT_AFFIRMATION_SETTINGS.notificationsPaused

  const rawStart = typeof obj.windowStart === 'string' ? obj.windowStart : ''
  const rawEnd = typeof obj.windowEnd === 'string' ? obj.windowEnd : ''
  const intervalMinutes = normalizeAffirmationInterval(
    typeof obj.intervalMinutes === 'number' ? obj.intervalMinutes : undefined,
  )

  if (isValidAffirmationWindow(rawStart, rawEnd)) {
    return {
      notificationsPaused,
      windowStart: rawStart,
      windowEnd: rawEnd,
      intervalMinutes,
    }
  }

  return {
    notificationsPaused,
    windowStart: DEFAULT_AFFIRMATION_SETTINGS.windowStart,
    windowEnd: DEFAULT_AFFIRMATION_SETTINGS.windowEnd,
    intervalMinutes,
  }
}

export function loadAffirmationSettings(): AffirmationSettings {
  if (typeof window === 'undefined') return DEFAULT_AFFIRMATION_SETTINGS
  try {
    const raw = window.localStorage.getItem(AFFIRMATION_SETTINGS_STORAGE_KEY)
    if (!raw) return DEFAULT_AFFIRMATION_SETTINGS
    return normalizeAffirmationSettings(JSON.parse(raw))
  } catch {
    return DEFAULT_AFFIRMATION_SETTINGS
  }
}

export function normalizeAffirmationSchedule(
  value: unknown,
): DailyAffirmationSchedule | null {
  if (!value || typeof value !== 'object') return null
  const obj = value as Record<string, unknown>
  if (typeof obj.date !== 'string' || !isValidDateKey(obj.date)) return null
  const windowStart =
    typeof obj.windowStart === 'string' &&
    parseTimeToMinutes(obj.windowStart) !== null
      ? obj.windowStart
      : DEFAULT_AFFIRMATION_SETTINGS.windowStart
  const windowEnd =
    typeof obj.windowEnd === 'string' &&
    parseTimeToMinutes(obj.windowEnd) !== null
      ? obj.windowEnd
      : DEFAULT_AFFIRMATION_SETTINGS.windowEnd

  if (!Array.isArray(obj.slots)) return null
  const slots: ScheduledAffirmationSlot[] = []
  for (const rawSlot of obj.slots) {
    if (!rawSlot || typeof rawSlot !== 'object') continue
    const s = rawSlot as Record<string, unknown>
    if (
      typeof s.affirmationId !== 'string' ||
      typeof s.time !== 'string' ||
      parseTimeToMinutes(s.time) === null
    ) {
      continue
    }
    const source =
      s.source === 'date-override' || s.source === 'daily-rotation'
        ? s.source
        : 'daily-rotation'
    const status =
      s.status === 'pending' ||
      s.status === 'delivered' ||
      s.status === 'missed'
        ? s.status
        : 'pending'
    const deliveredAt =
      typeof s.deliveredAt === 'string' ? s.deliveredAt : undefined
    slots.push({
      affirmationId: s.affirmationId,
      time: s.time,
      source,
      status,
      deliveredAt,
    })
  }

  const intervalMinutes = normalizeAffirmationInterval(
    typeof obj.intervalMinutes === 'number' ? obj.intervalMinutes : undefined,
  )
  const startCycleIndex =
    typeof obj.startCycleIndex === 'number' &&
    Number.isInteger(obj.startCycleIndex) &&
    obj.startCycleIndex >= 0
      ? obj.startCycleIndex
      : 0
  const nextCycleIndex =
    typeof obj.nextCycleIndex === 'number' &&
    Number.isInteger(obj.nextCycleIndex) &&
    obj.nextCycleIndex >= 0
      ? obj.nextCycleIndex
      : undefined

  return {
    date: obj.date,
    windowStart,
    windowEnd,
    intervalMinutes,
    startCycleIndex,
    nextCycleIndex,
    slots,
  }
}

export function loadAffirmationSchedule(): DailyAffirmationSchedule | null {
  if (typeof window === 'undefined') return null
  try {
    const raw = window.localStorage.getItem(AFFIRMATION_SCHEDULE_STORAGE_KEY)
    if (!raw) return null
    return normalizeAffirmationSchedule(JSON.parse(raw))
  } catch {
    return null
  }
}

export function loadUpcomingAffirmationSchedules(): Record<
  string,
  DailyAffirmationSchedule
> {
  if (typeof window === 'undefined') return {}
  try {
    const raw = window.localStorage.getItem(AFFIRMATION_UPCOMING_STORAGE_KEY)
    if (!raw) return {}
    const parsed: unknown = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object') return {}
    const result: Record<string, DailyAffirmationSchedule> = {}
    for (const [dateKey, sched] of Object.entries(
      parsed as Record<string, unknown>,
    )) {
      if (!isValidDateKey(dateKey)) continue
      const normalized = normalizeAffirmationSchedule(sched)
      if (normalized && normalized.date === dateKey) {
        result[dateKey] = normalized
      }
    }
    return result
  } catch {
    return {}
  }
}

function isValidHabit(value: unknown): value is Habit {
  if (!value || typeof value !== 'object') return false
  const item = value as Record<string, unknown>
  return (
    typeof item.id === 'string' &&
    typeof item.name === 'string' &&
    typeof item.description === 'string' &&
    (item.scheduleType === 'daily' || item.scheduleType === 'weekly') &&
    Array.isArray(item.daysOfWeek) &&
    item.daysOfWeek.every(
      (d) => typeof d === 'number' && Number.isInteger(d) && d >= 0 && d <= 6,
    ) &&
    Array.isArray(item.completedDates) &&
    item.completedDates.every((d) => typeof d === 'string') &&
    typeof item.createdAt === 'string'
  )
}

function isValidGrowthEntry(value: unknown): value is GrowthEntry {
  if (!value || typeof value !== 'object') return false
  const item = value as Record<string, unknown>
  return (
    typeof item.id === 'string' &&
    typeof item.title === 'string' &&
    typeof item.note === 'string' &&
    typeof item.date === 'string' &&
    typeof item.category === 'string' &&
    typeof item.createdAt === 'string'
  )
}

function loadValidatedArray<T>(
  key: string,
  guard: (value: unknown) => value is T,
): T[] {
  if (typeof window === 'undefined') return []
  try {
    const raw = window.localStorage.getItem(key)
    if (!raw) return []
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed.filter(guard)
  } catch {
    return []
  }
}

export function loadTasks(): Task[] {
  if (typeof window === 'undefined') return []
  try {
    const raw = window.localStorage.getItem(TASKS_STORAGE_KEY)
    if (!raw) return []
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed
      .map(normalizeTask)
      .filter((task): task is Task => task !== null)
  } catch {
    return []
  }
}

export const loadGoals = (): Goal[] =>
  loadValidatedArray(GOALS_STORAGE_KEY, isValidGoal)

export function loadReminders(): Reminder[] {
  if (typeof window === 'undefined') return []
  try {
    const raw = window.localStorage.getItem(REMINDERS_STORAGE_KEY)
    if (!raw) return []
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed
      .map(normalizeReminder)
      .filter((r): r is Reminder => r !== null)
  } catch {
    return []
  }
}

export const loadFocusHistory = (): FocusSession[] =>
  loadValidatedArray(FOCUS_HISTORY_STORAGE_KEY, isValidFocusSession)

export const loadVisionItems = (): VisionItem[] =>
  loadValidatedArray(VISION_ITEMS_STORAGE_KEY, isValidVisionItem)

export function loadAffirmations(): Affirmation[] {
  if (typeof window === 'undefined') return []
  try {
    const raw = window.localStorage.getItem(AFFIRMATIONS_STORAGE_KEY)
    if (!raw) return []
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed
      .map(normalizeAffirmation)
      .filter((a): a is Affirmation => a !== null)
  } catch {
    return []
  }
}

export const loadHabits = (): Habit[] =>
  loadValidatedArray(HABITS_STORAGE_KEY, isValidHabit)

export const loadGrowthEntries = (): GrowthEntry[] =>
  loadValidatedArray(GROWTH_ENTRIES_STORAGE_KEY, isValidGrowthEntry)

export function getModeDurationSeconds(
  mode: FocusMode,
  settings: FocusSettings,
): number {
  switch (mode) {
    case 'focus':
      return settings.focusMinutes * 60
    case 'short-break':
      return settings.shortBreakMinutes * 60
    case 'long-break':
      return settings.longBreakMinutes * 60
  }
}

export function createInitialFocusTimer(
  settings: FocusSettings,
): FocusTimerState {
  const durationSeconds = getModeDurationSeconds('focus', settings)
  return {
    mode: 'focus',
    status: 'idle',
    durationSeconds,
    remainingSeconds: durationSeconds,
    endTimeMs: null,
    completedFocusInCycle: 0,
    targetType: 'none',
    targetId: '',
  }
}

function normalizeFocusSettings(value: unknown): FocusSettings {
  if (!value || typeof value !== 'object') return DEFAULT_FOCUS_SETTINGS
  const obj = value as Record<string, unknown>
  return {
    focusMinutes: clampInt(
      obj.focusMinutes,
      1,
      180,
      DEFAULT_FOCUS_SETTINGS.focusMinutes,
    ),
    shortBreakMinutes: clampInt(
      obj.shortBreakMinutes,
      1,
      60,
      DEFAULT_FOCUS_SETTINGS.shortBreakMinutes,
    ),
    longBreakMinutes: clampInt(
      obj.longBreakMinutes,
      1,
      90,
      DEFAULT_FOCUS_SETTINGS.longBreakMinutes,
    ),
    longBreakInterval: clampInt(
      obj.longBreakInterval,
      2,
      12,
      DEFAULT_FOCUS_SETTINGS.longBreakInterval,
    ),
  }
}

export function loadFocusSettings(): FocusSettings {
  if (typeof window === 'undefined') return DEFAULT_FOCUS_SETTINGS
  try {
    const raw = window.localStorage.getItem(FOCUS_SETTINGS_STORAGE_KEY)
    if (!raw) return DEFAULT_FOCUS_SETTINGS
    return normalizeFocusSettings(JSON.parse(raw))
  } catch {
    return DEFAULT_FOCUS_SETTINGS
  }
}

export function loadFocusTimer(settings: FocusSettings): FocusTimerState {
  const fallback = createInitialFocusTimer(settings)
  if (typeof window === 'undefined') return fallback
  try {
    const raw = window.localStorage.getItem(FOCUS_TIMER_STORAGE_KEY)
    if (!raw) return fallback
    const parsed: unknown = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object') return fallback
    const obj = parsed as Record<string, unknown>
    const mode: FocusMode =
      obj.mode === 'focus' ||
      obj.mode === 'short-break' ||
      obj.mode === 'long-break'
        ? obj.mode
        : 'focus'
    const status =
      obj.status === 'idle' ||
      obj.status === 'running' ||
      obj.status === 'paused'
        ? obj.status
        : 'idle'
    const targetType =
      obj.targetType === 'none' ||
      obj.targetType === 'task' ||
      obj.targetType === 'goal'
        ? obj.targetType
        : 'none'
    const defaultDuration = getModeDurationSeconds(mode, settings)
    const durationSeconds = clampInt(
      obj.durationSeconds,
      60,
      10800,
      defaultDuration,
    )
    const remainingSeconds = clampInt(
      obj.remainingSeconds,
      0,
      10800,
      durationSeconds,
    )
    const endTimeMs =
      status === 'running' &&
      typeof obj.endTimeMs === 'number' &&
      Number.isFinite(obj.endTimeMs)
        ? obj.endTimeMs
        : null

    return {
      mode,
      status: endTimeMs === null && status === 'running' ? 'idle' : status,
      durationSeconds,
      remainingSeconds,
      endTimeMs,
      completedFocusInCycle: clampInt(obj.completedFocusInCycle, 0, 100, 0),
      targetType,
      targetId: typeof obj.targetId === 'string' ? obj.targetId : '',
    }
  } catch {
    return fallback
  }
}

export function parseWorkspaceBackup(rawJson: string): WorkspaceBackup {
  let parsed: unknown
  try {
    parsed = JSON.parse(rawJson)
  } catch {
    throw new Error('The selected file is not valid JSON.')
  }

  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Invalid backup format.')
  }

  const obj = parsed as Record<string, unknown>
  const hasKnownSection =
    Array.isArray(obj.tasks) ||
    Array.isArray(obj.goals) ||
    Array.isArray(obj.reminders) ||
    Array.isArray(obj.habits) ||
    Array.isArray(obj.visionItems) ||
    Array.isArray(obj.affirmations) ||
    typeof obj.profile === 'object'

  if (!hasKnownSection) {
    throw new Error('This file does not appear to be a GoalSpace backup.')
  }

  const themePreference: ThemePreference =
    obj.themePreference === 'light' ||
    obj.themePreference === 'dark' ||
    obj.themePreference === 'system'
      ? obj.themePreference
      : 'system'

  return {
    version: 1,
    exportedAt:
      typeof obj.exportedAt === 'string'
        ? obj.exportedAt
        : new Date().toISOString(),
    themePreference,
    notificationsEnabled:
      typeof obj.notificationsEnabled === 'boolean'
        ? obj.notificationsEnabled
        : true,
    profile: normalizeProfile(obj.profile),
    tasks: Array.isArray(obj.tasks)
      ? obj.tasks
          .map(normalizeTask)
          .filter((task): task is Task => task !== null)
      : [],
    goals: Array.isArray(obj.goals) ? obj.goals.filter(isValidGoal) : [],
    reminders: Array.isArray(obj.reminders)
      ? obj.reminders
          .map(normalizeReminder)
          .filter((r): r is Reminder => r !== null)
      : [],
    focusSettings: normalizeFocusSettings(obj.focusSettings),
    focusHistory: Array.isArray(obj.focusHistory)
      ? obj.focusHistory.filter(isValidFocusSession)
      : [],
    visionItems: Array.isArray(obj.visionItems)
      ? obj.visionItems.filter(isValidVisionItem)
      : [],
    affirmations: Array.isArray(obj.affirmations)
      ? obj.affirmations
          .map(normalizeAffirmation)
          .filter((a): a is Affirmation => a !== null)
      : [],
    affirmationSettings: obj.affirmationSettings
      ? normalizeAffirmationSettings(obj.affirmationSettings)
      : undefined,
    affirmationSchedule: obj.affirmationSchedule
      ? normalizeAffirmationSchedule(obj.affirmationSchedule)
      : undefined,
    habits: Array.isArray(obj.habits) ? obj.habits.filter(isValidHabit) : [],
    growthEntries: Array.isArray(obj.growthEntries)
      ? obj.growthEntries.filter(isValidGrowthEntry)
      : [],
  }
}

function escapeCsvCell(value: string): string {
  const safe = value.replace(/"/g, '""')
  return `"${safe}"`
}

export function buildTasksCsv(tasks: Task[], goals: Goal[]): string {
  const goalMap = new Map(goals.map((g) => [g.id, g.title]))
  const header = [
    'Title',
    'Description',
    'Priority',
    'Status',
    'Due Date',
    'Start Time',
    'Duration (min)',
    'Urgent',
    'Important',
    'Linked Goal',
    'Type',
    'Completed Dates',
  ]

  const rows = tasks.map((task) => [
    escapeCsvCell(task.title),
    escapeCsvCell(task.description),
    escapeCsvCell(task.priority),
    escapeCsvCell(isTaskCompleted(task) ? 'Completed' : 'Pending'),
    escapeCsvCell(task.dueDate),
    escapeCsvCell(task.startTime ?? ''),
    escapeCsvCell(
      task.durationMinutes !== undefined ? String(task.durationMinutes) : '',
    ),
    escapeCsvCell(
      task.urgent !== undefined ? (task.urgent ? 'Yes' : 'No') : '',
    ),
    escapeCsvCell(
      task.important !== undefined ? (task.important ? 'Yes' : 'No') : '',
    ),
    escapeCsvCell(task.goalId ? goalMap.get(task.goalId) ?? '' : ''),
    escapeCsvCell(task.type === 'routine' ? 'Daily Routine' : 'Specific Day'),
    escapeCsvCell(task.completedDates.join('; ')),
  ])

  return [header.join(','), ...rows.map((r) => r.join(','))].join('\n')
}
