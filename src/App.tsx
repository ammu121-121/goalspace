import { useEffect, useRef, useState } from 'react'
import './App.css'
import { FocusView } from './components/FocusView'
import { GoalsView } from './components/GoalsView'
import { HabitsView } from './components/HabitsView'
import { Header } from './components/Header'
import { HomeView } from './components/HomeView'
import { BellIcon } from './components/Icons'
import { MatrixView } from './components/MatrixView'
import { PlannerView } from './components/PlannerView'
import { ProfileView } from './components/ProfileView'
import { ProgressView } from './components/ProgressView'
import {
  RemindersView,
  type NotificationPermissionState,
} from './components/RemindersView'
import { SettingsView } from './components/SettingsView'
import { Sidebar } from './components/Sidebar'
import { TasksView } from './components/TasksView'
import { VisionView } from './components/VisionView'
import { NAV_ITEMS } from './data/navigation'
import type {
  FocusMode,
  FocusSession,
  FocusSettings,
  FocusTargetType,
  FocusTimerState,
} from './types/focus'
import type { Goal } from './types/goal'
import type {
  GrowthEntry,
  GrowthEntryDraft,
  Habit,
  HabitDraft,
} from './types/habit'
import type { NavSection, Theme, ThemePreference } from './types/navigation'
import type { UserProfile } from './types/profile'
import type {
  Reminder,
  ReminderDraft,
  ReminderTargetType,
} from './types/reminder'
import type { Task, TaskDraft } from './types/task'
import type {
  Affirmation,
  AffirmationDraft,
  AffirmationSettings,
  DailyAffirmationSchedule,
  VisionItem,
  VisionItemDraft,
} from './types/vision'
import {
  areAffirmationSchedulesEqual,
  DEFAULT_AFFIRMATION_SETTINGS,
  evaluateAffirmationScheduleDue,
  getLocalDateKeyFromIso,
  getSlotKey,
  isAffirmationDateOverride,
  syncDailyAffirmationSchedule,
  syncUpcomingAffirmationSchedules,
} from './utils/affirmation'
import {
  formatCountdown,
  formatReminderDateTime,
  formatTime,
  getTodayDateString,
  isReminderPastDue,
} from './utils/date'
import {
  AFFIRMATIONS_STORAGE_KEY,
  AFFIRMATION_SCHEDULE_STORAGE_KEY,
  AFFIRMATION_SETTINGS_STORAGE_KEY,
  AFFIRMATION_UPCOMING_STORAGE_KEY,
  DEFAULT_FOCUS_SETTINGS,
  DEFAULT_PROFILE,
  FOCUS_HISTORY_STORAGE_KEY,
  FOCUS_SETTINGS_STORAGE_KEY,
  FOCUS_TIMER_STORAGE_KEY,
  GOALS_STORAGE_KEY,
  GROWTH_ENTRIES_STORAGE_KEY,
  HABITS_STORAGE_KEY,
  NOTIFICATIONS_ENABLED_STORAGE_KEY,
  PROFILE_STORAGE_KEY,
  REMINDERS_STORAGE_KEY,
  TASKS_STORAGE_KEY,
  THEME_STORAGE_KEY,
  VISION_ITEMS_STORAGE_KEY,
  buildTasksCsv,
  createInitialFocusTimer,
  getModeDurationSeconds,
  loadAffirmationSchedule,
  loadAffirmationSettings,
  loadAffirmations,
  loadUpcomingAffirmationSchedules,
  loadFocusHistory,
  loadFocusSettings,
  loadFocusTimer,
  loadGoals,
  loadGrowthEntries,
  loadHabits,
  loadNotificationsEnabled,
  loadProfile,
  loadReminders,
  loadTasks,
  loadThemePreference,
  loadVisionItems,
  parseWorkspaceBackup,
  saveToStorage,
  type WorkspaceBackup,
} from './utils/storage'
import { isTaskCompleted, toggleTaskCompletionForDate } from './utils/tasks'
import {
  buildPushSyncBundle,
  computeEndpointSha256Hex,
  evaluatePermissionAndSubscription,
  fetchPushStatusAndReceipts,
  getActivePushSubscription,
  hasPendingSwSubscriptionSync,
  isBrowserPushSupported,
  isPushApiConfigured,
  loadPendingPushSyncFlag,
  registerUpdatedSubscriptionWithBackend,
  resolveActiveServiceWorkerRegistration,
  runTestPushWithRecovery,
  savePendingPushSyncFlag,
  sendTestPushNotification,
  subscribeDeviceToWebPush,
  syncPushQueueToBackend,
  unsubscribeDeviceFromWebPush,
  type AffirmationCycleConfigPayload,
  type PushJobPayload,
  type PushReceipt,
} from './utils/webPush'

const VALID_SECTIONS: NavSection[] = [
  'home',
  'planner',
  'tasks',
  'goals',
  'matrix',
  'reminders',
  'focus',
  'vision',
  'habits',
  'progress',
  'profile',
  'settings',
]

function getInitialActiveSection(): NavSection {
  if (typeof window === 'undefined') return 'home'
  try {
    const param = new URLSearchParams(window.location.search).get('section')
    if (param && VALID_SECTIONS.includes(param as NavSection)) {
      return param as NavSection
    }
  } catch {
    // Ignore malformed query strings
  }
  return 'home'
}

interface InAppAlert {
  id: string
  reminderId?: string
  affirmationId?: string
  title: string
  meta: string
}

function getSystemTheme(): Theme {
  if (typeof window === 'undefined') return 'light'
  return window.matchMedia('(prefers-color-scheme: dark)').matches
    ? 'dark'
    : 'light'
}

function getInitialNotificationPermission(): NotificationPermissionState {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported'
  }
  return Notification.permission
}

function downloadTextFile(filename: string, content: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}

export default function App() {
  const [activeSection, setActiveSection] = useState<NavSection>(
    getInitialActiveSection,
  )
  const [mobileNavOpen, setMobileNavOpen] = useState(false)

  const [themePreference, setThemePreference] = useState<ThemePreference>(
    loadThemePreference,
  )
  const [systemTheme, setSystemTheme] = useState<Theme>(getSystemTheme)
  const effectiveTheme: Theme =
    themePreference === 'system' ? systemTheme : themePreference

  const [profile, setProfile] = useState<UserProfile>(loadProfile)
  const [tasks, setTasks] = useState<Task[]>(loadTasks)
  const [goals, setGoals] = useState<Goal[]>(loadGoals)
  const [reminders, setReminders] = useState<Reminder[]>(loadReminders)

  const [focusSettings, setFocusSettings] =
    useState<FocusSettings>(loadFocusSettings)
  const [focusTimer, setFocusTimer] = useState<FocusTimerState>(() =>
    loadFocusTimer(loadFocusSettings()),
  )
  const [focusHistory, setFocusHistory] =
    useState<FocusSession[]>(loadFocusHistory)

  const [visionItems, setVisionItems] = useState<VisionItem[]>(loadVisionItems)
  const [affirmations, setAffirmations] =
    useState<Affirmation[]>(loadAffirmations)
  const [affirmationSettings, setAffirmationSettings] =
    useState<AffirmationSettings>(loadAffirmationSettings)
  const [dailyAffirmationSchedule, setDailyAffirmationSchedule] =
    useState<DailyAffirmationSchedule>(() => {
      const now = new Date()
      const today = getTodayDateString()
      const storedToday = loadAffirmationSchedule()
      const cachedUpcoming = loadUpcomingAffirmationSchedules()
      const seed =
        storedToday?.date === today
          ? storedToday
          : cachedUpcoming[today] ?? storedToday
      return syncDailyAffirmationSchedule(
        seed,
        affirmations,
        affirmationSettings,
        today,
        { nowMinutes: now.getHours() * 60 + now.getMinutes() },
      )
    })
  const [upcomingAffirmationSchedules, setUpcomingAffirmationSchedules] =
    useState<Record<string, DailyAffirmationSchedule>>(() =>
      syncUpcomingAffirmationSchedules(
        loadUpcomingAffirmationSchedules(),
        dailyAffirmationSchedule,
        affirmations,
        affirmationSettings,
        getTodayDateString(),
      ),
    )
  const [visionStorageError, setVisionStorageError] = useState('')

  const [habits, setHabits] = useState<Habit[]>(loadHabits)
  const [growthEntries, setGrowthEntries] =
    useState<GrowthEntry[]>(loadGrowthEntries)

  const [notificationsEnabled, setNotificationsEnabled] = useState<boolean>(
    loadNotificationsEnabled,
  )
  const [notificationPermission, setNotificationPermission] =
    useState<NotificationPermissionState>(getInitialNotificationPermission)
  const [inAppAlerts, setInAppAlerts] = useState<InAppAlert[]>([])
  const [prefillReminderTarget, setPrefillReminderTarget] = useState<{
    targetType: ReminderTargetType
    targetId: string
  } | null>(null)
  const [nowTimestamp, setNowTimestamp] = useState<number>(() => Date.now())
  const swRegistrationRef = useRef<ServiceWorkerRegistration | null>(null)

  const pushSupported = isBrowserPushSupported()
  const pushConfigured = isPushApiConfigured()
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator === 'undefined' ? true : navigator.onLine,
  )
  const [pushSubscribed, setPushSubscribed] = useState(false)
  const [pushBusy, setPushBusy] = useState(false)
  const [pushQueuedCount, setPushQueuedCount] = useState<number | null>(null)
  const [pushStatusMessage, setPushStatusMessage] = useState('')
  const [pushErrorMessage, setPushErrorMessage] = useState('')
  const lastReceiptPollMsRef = useRef<number>(0)
  const pushRecoveringRef = useRef(false)
  const pushSubscribedRef = useRef(false)
  const hasPendingPushSyncRef = useRef<boolean>(loadPendingPushSyncFlag())
  const pushSyncBuilderRef = useRef<
    | (() => {
        jobs: PushJobPayload[]
        cycleConfig: AffirmationCycleConfigPayload
      })
    | null
  >(null)

  const parseReceiptSlotInfo = (
    receipt: PushReceipt & { tag?: string },
  ): { dateKey: string | null; timeStr: string | null } => {
    if (typeof receipt.tag === 'string') {
      const tagMatch = receipt.tag.match(
        /^goalspace-affirmation-(\d{4}-\d{2}-\d{2})-(\d{2}:\d{2})-/,
      )
      if (tagMatch) {
        return { dateKey: tagMatch[1], timeStr: tagMatch[2] }
      }
    }
    const lastColon = receipt.receipt_id.lastIndexOf(':')
    if (lastColon !== -1) {
      const maybeMs = Number(receipt.receipt_id.slice(lastColon + 1))
      if (Number.isFinite(maybeMs) && maybeMs > 1_000_000_000_000) {
        const dt = new Date(maybeMs)
        const y = dt.getFullYear()
        const m = String(dt.getMonth() + 1).padStart(2, '0')
        const d = String(dt.getDate()).padStart(2, '0')
        const hh = String(dt.getHours()).padStart(2, '0')
        const mm = String(dt.getMinutes()).padStart(2, '0')
        return { dateKey: `${y}-${m}-${d}`, timeStr: `${hh}:${mm}` }
      }
    }
    return {
      dateKey: getLocalDateKeyFromIso(receipt.delivered_at),
      timeStr: null,
    }
  }

  const applyDeliveredReceipts = (
    receipts: (PushReceipt & { tag?: string })[],
  ) => {
    if (receipts.length === 0) return
    const reminderDeliveredMap = new Map<string, string>()
    const affirmationLatestMap = new Map<
      string,
      { deliveredAt: string; deliveredDate: string }
    >()
    const slotDeliveredEntries: {
      itemId: string
      dateKey: string
      timeStr: string | null
      deliveredAt: string
    }[] = []

    for (const r of receipts) {
      if (r.kind === 'reminder') {
        reminderDeliveredMap.set(r.item_id, r.delivered_at)
      } else if (r.kind === 'affirmation') {
        const { dateKey, timeStr } = parseReceiptSlotInfo(r)
        const deliveredDate =
          dateKey ??
          getLocalDateKeyFromIso(r.delivered_at) ??
          getTodayDateString()

        const prevLatest = affirmationLatestMap.get(r.item_id)
        if (!prevLatest || r.delivered_at > prevLatest.deliveredAt) {
          affirmationLatestMap.set(r.item_id, {
            deliveredAt: r.delivered_at,
            deliveredDate,
          })
        }
        slotDeliveredEntries.push({
          itemId: r.item_id,
          dateKey: deliveredDate,
          timeStr,
          deliveredAt: r.delivered_at,
        })
      }
    }

    if (reminderDeliveredMap.size > 0) {
      setReminders((prev) =>
        prev.map((rem) => {
          const deliveredAt = reminderDeliveredMap.get(rem.id)
          if (!deliveredAt || rem.notifiedAt) return rem
          return { ...rem, notifiedAt: deliveredAt }
        }),
      )
    }

    if (affirmationLatestMap.size > 0) {
      setAffirmations((prev) =>
        prev.map((aff) => {
          const entry = affirmationLatestMap.get(aff.id)
          if (!entry) return aff
          if (aff.notifiedAt && aff.notifiedAt >= entry.deliveredAt) return aff
          return {
            ...aff,
            notifiedAt: entry.deliveredAt,
            notifiedDate: entry.deliveredDate,
          }
        }),
      )

      const markScheduleSlots = (
        sched: DailyAffirmationSchedule,
      ): DailyAffirmationSchedule => {
        const matchingForDay = slotDeliveredEntries.filter(
          (e) => e.dateKey === sched.date,
        )
        if (matchingForDay.length === 0) return sched
        let changed = false
        const consumed = new Set<number>()
        const nextSlots = sched.slots.map((slot) => {
          const exactIdx = matchingForDay.findIndex((entry, idx) => {
            if (consumed.has(idx)) return false
            if (entry.itemId !== slot.affirmationId) return false
            return entry.timeStr === null || entry.timeStr === slot.time
          })
          if (exactIdx === -1) return slot
          consumed.add(exactIdx)
          if (slot.status === 'delivered') return slot
          changed = true
          return {
            ...slot,
            status: 'delivered' as const,
            deliveredAt: matchingForDay[exactIdx].deliveredAt,
          }
        })

        // Backfill any slots delivered server-side before the client generated/reopened today's schedule
        for (let idx = 0; idx < matchingForDay.length; idx++) {
          if (consumed.has(idx)) continue
          const entry = matchingForDay[idx]
          if (!entry.timeStr) continue
          const duplicateExists = nextSlots.some(
            (slot) =>
              slot.affirmationId === entry.itemId &&
              slot.time === entry.timeStr,
          )
          if (duplicateExists) continue
          const isOverride = affirmations.some(
            (a) => a.id === entry.itemId && a.scheduledDate === sched.date,
          )
          nextSlots.push({
            affirmationId: entry.itemId,
            time: entry.timeStr,
            source: isOverride ? 'date-override' : 'daily-rotation',
            status: 'delivered' as const,
            deliveredAt: entry.deliveredAt,
          })
          changed = true
        }

        if (!changed) return sched
        nextSlots.sort(
          (a, b) =>
            a.time.localeCompare(b.time) ||
            a.affirmationId.localeCompare(b.affirmationId),
        )
        return { ...sched, slots: nextSlots }
      }

      setDailyAffirmationSchedule((prev) => markScheduleSlots(prev))
      setUpcomingAffirmationSchedules((prev) => {
        let anyChanged = false
        const next: Record<string, DailyAffirmationSchedule> = {}
        for (const [k, sched] of Object.entries(prev)) {
          const updated = markScheduleSlots(sched)
          if (updated !== sched) anyChanged = true
          next[k] = updated
        }
        return anyChanged ? next : prev
      })
    }
  }

  const pollPushReceiptsRef = useRef<(force?: boolean) => Promise<void>>(async () => {})
  const applyReceiptsRef = useRef<
    (receipts: (PushReceipt & { tag?: string })[]) => void
  >(() => {})
  const recoverSubscriptionRef = useRef<
    (options?: { rotateExpiredSubscription?: boolean }) => Promise<boolean>
  >(async () => false)
  const flushPushSyncRef = useRef<(keepalive?: boolean) => Promise<void>>(
    async () => {},
  )

  const markPendingPushSync = (pending: boolean) => {
    hasPendingPushSyncRef.current = pending
    savePendingPushSyncFlag(pending)
  }

  const flushPushSync = async (keepalive = false): Promise<void> => {
    if (
      !pushSubscribedRef.current ||
      !isPushApiConfigured() ||
      !pushSyncBuilderRef.current
    ) {
      return
    }
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      markPendingPushSync(true)
      return
    }
    const { jobs, cycleConfig } = pushSyncBuilderRef.current()
    const res = await syncPushQueueToBackend(jobs, cycleConfig, keepalive)
    if (res.ok) {
      markPendingPushSync(false)
      setPushQueuedCount(res.queuedCount)
    } else if (res.notSubscribed) {
      await recoverServerPushSubscription()
    } else {
      markPendingPushSync(true)
    }
  }

  const recoverServerPushSubscription = async (options?: {
    rotateExpiredSubscription?: boolean
  }): Promise<boolean> => {
    const swReg = swRegistrationRef.current
    if (!swReg || !isPushApiConfigured()) return false
    if (typeof navigator !== 'undefined' && !navigator.onLine) return false
    if (
      typeof Notification === 'undefined' ||
      Notification.permission !== 'granted'
    ) {
      setPushSubscribed(false)
      return false
    }
    if (pushRecoveringRef.current) return false
    pushRecoveringRef.current = true
    try {
      await subscribeDeviceToWebPush(swReg, {
        forceRotateSubscription: Boolean(options?.rotateExpiredSubscription),
        allowPrompt: false,
      })
      setPushSubscribed(true)
      setPushErrorMessage('')
      if (pushSyncBuilderRef.current) {
        const { jobs, cycleConfig } = pushSyncBuilderRef.current()
        const syncRes = await syncPushQueueToBackend(jobs, cycleConfig)
        if (syncRes.ok) {
          markPendingPushSync(false)
          setPushQueuedCount(syncRes.queuedCount)
        } else {
          markPendingPushSync(true)
        }
      }
      return true
    } catch (err) {
      setPushSubscribed(false)
      setPushErrorMessage(
        err instanceof Error
          ? err.message
          : 'Background push subscription expired on server. Please re-enable notifications.',
      )
      return false
    } finally {
      pushRecoveringRef.current = false
    }
  }

  const pollPushReceipts = async (force = false) => {
    const currentPerm = getInitialNotificationPermission()
    setNotificationPermission(currentPerm)
    if (!swRegistrationRef.current || !isPushApiConfigured()) return
    const nowMs = Date.now()
    if (!force && nowMs - lastReceiptPollMsRef.current < 30_000) return
    lastReceiptPollMsRef.current = nowMs
    const activeSub = await getActivePushSubscription(swRegistrationRef.current)
    const permState = evaluatePermissionAndSubscription(
      Boolean(activeSub),
      currentPerm,
    )
    setPushSubscribed(permState.subscribed)
    if (!permState.subscribed) {
      if (permState.permissionWarning && (activeSub || pushSubscribedRef.current)) {
        setPushQueuedCount(0)
        setPushStatusMessage('')
        setPushErrorMessage(permState.permissionWarning)
      }
      return
    }
    if (!activeSub) return
    if (typeof navigator !== 'undefined' && !navigator.onLine) return

    const status = await fetchPushStatusAndReceipts()
    if (!status) return
    if (!status.subscribed) {
      await recoverServerPushSubscription()
      return
    }

    const [localEndpointHash, pendingSwSubSync] = await Promise.all([
      computeEndpointSha256Hex(activeSub.endpoint),
      hasPendingSwSubscriptionSync(),
    ])
    const endpointMismatch =
      Boolean(status.endpointHash && localEndpointHash) &&
      status.endpointHash !== localEndpointHash

    if (endpointMismatch || pendingSwSubSync) {
      const synced = await registerUpdatedSubscriptionWithBackend(
        activeSub.toJSON(),
      )
      if (!synced) {
        await recoverServerPushSubscription()
        return
      }
    }

    setPushErrorMessage('')
    setPushQueuedCount(status.queuedJobs)
    if (status.receipts.length > 0) {
      applyDeliveredReceipts(status.receipts)
      await fetchPushStatusAndReceipts(
        status.receipts.map((r) => r.receipt_id),
      )
    }

    if (hasPendingPushSyncRef.current) {
      await flushPushSync(false)
    }
  }

  useEffect(() => {
    applyReceiptsRef.current = applyDeliveredReceipts
    pollPushReceiptsRef.current = pollPushReceipts
    recoverSubscriptionRef.current = recoverServerPushSubscription
    flushPushSyncRef.current = flushPushSync
    pushSubscribedRef.current = pushSubscribed
    pushSyncBuilderRef.current = () =>
      buildPushSyncBundle({
        notificationsEnabled,
        reminders,
        tasks,
        goals,
        affirmations,
        affirmationSettings,
        upcomingSchedules: upcomingAffirmationSchedules,
      })
  })

  useEffect(() => {
    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) {
      return
    }
    let cancelled = false

    navigator.serviceWorker
      .register('/sw.js', { scope: '/' })
      .then(async (reg) => {
        if (cancelled) return
        const activeReg = await resolveActiveServiceWorkerRegistration(reg)
        if (cancelled) return
        swRegistrationRef.current = activeReg
        await pollPushReceiptsRef.current(true)
      })
      .catch(() => {
        // Service Worker unavailable, failed registration, or activation timed out
      })

    const handleSwMessage = (event: MessageEvent) => {
      const data = event.data as
        | {
            type?: string
            section?: string
            subscription?: PushSubscriptionJSON
            payload?: {
              kind?: string
              itemId?: string
              tag?: string
              deliveredAt?: string
            }
          }
        | undefined
      if (!data || typeof data.type !== 'string') return

      if (
        data.type === 'GOALSPACE_NAVIGATE' &&
        data.section &&
        VALID_SECTIONS.includes(data.section as NavSection)
      ) {
        setActiveSection(data.section as NavSection)
      } else if (
        data.type === 'GOALSPACE_PUSH_SUBSCRIPTION_CHANGED' &&
        data.subscription
      ) {
        void registerUpdatedSubscriptionWithBackend(data.subscription).then(
          (ok) => {
            if (ok) {
              setPushSubscribed(true)
              if (hasPendingPushSyncRef.current) {
                void flushPushSyncRef.current(false)
              }
            }
          },
        )
      } else if (
        data.type === 'GOALSPACE_PUSH_RECEIVED' &&
        data.payload?.itemId &&
        data.payload.kind
      ) {
        applyReceiptsRef.current([
          {
            receipt_id: `sw:${data.payload.itemId}`,
            device_id: '',
            kind: data.payload.kind,
            item_id: data.payload.itemId,
            tag: data.payload.tag,
            delivered_at: data.payload.deliveredAt || new Date().toISOString(),
            status: 'delivered',
          },
        ])
      }
    }

    const handleResume = () => {
      if (document.visibilityState === 'visible') {
        setIsOnline(typeof navigator === 'undefined' ? true : navigator.onLine)
        void pollPushReceiptsRef.current(false)
        if (hasPendingPushSyncRef.current) {
          void flushPushSyncRef.current(false)
        }
      }
    }

    const handleOnline = () => {
      setIsOnline(true)
      void pollPushReceiptsRef.current(true)
      if (hasPendingPushSyncRef.current) {
        void flushPushSyncRef.current(false)
      }
    }

    const handleOffline = () => {
      setIsOnline(false)
    }

    navigator.serviceWorker.addEventListener('message', handleSwMessage)
    window.addEventListener('focus', handleResume)
    window.addEventListener('online', handleOnline)
    window.addEventListener('offline', handleOffline)
    document.addEventListener('visibilitychange', handleResume)
    return () => {
      cancelled = true
      navigator.serviceWorker.removeEventListener('message', handleSwMessage)
      window.removeEventListener('focus', handleResume)
      window.removeEventListener('online', handleOnline)
      window.removeEventListener('offline', handleOffline)
      document.removeEventListener('visibilitychange', handleResume)
    }
  }, [])

  useEffect(() => {
    if (typeof window === 'undefined') return
    const media = window.matchMedia('(prefers-color-scheme: dark)')
    const handleChange = () => {
      setSystemTheme(media.matches ? 'dark' : 'light')
    }
    media.addEventListener('change', handleChange)
    return () => media.removeEventListener('change', handleChange)
  }, [])

  useEffect(() => {
    document.documentElement.dataset.theme = effectiveTheme
    saveToStorage(THEME_STORAGE_KEY, themePreference)
  }, [effectiveTheme, themePreference])

  useEffect(() => {
    saveToStorage(PROFILE_STORAGE_KEY, profile)
  }, [profile])

  useEffect(() => {
    saveToStorage(TASKS_STORAGE_KEY, tasks)
  }, [tasks])

  useEffect(() => {
    saveToStorage(GOALS_STORAGE_KEY, goals)
  }, [goals])

  useEffect(() => {
    saveToStorage(REMINDERS_STORAGE_KEY, reminders)
  }, [reminders])

  useEffect(() => {
    saveToStorage(FOCUS_SETTINGS_STORAGE_KEY, focusSettings)
  }, [focusSettings])

  useEffect(() => {
    saveToStorage(FOCUS_TIMER_STORAGE_KEY, focusTimer)
  }, [focusTimer])

  useEffect(() => {
    saveToStorage(FOCUS_HISTORY_STORAGE_KEY, focusHistory)
  }, [focusHistory])

  useEffect(() => {
    saveToStorage(AFFIRMATIONS_STORAGE_KEY, affirmations)
  }, [affirmations])

  useEffect(() => {
    saveToStorage(AFFIRMATION_SETTINGS_STORAGE_KEY, affirmationSettings)
  }, [affirmationSettings])

  useEffect(() => {
    saveToStorage(AFFIRMATION_SCHEDULE_STORAGE_KEY, dailyAffirmationSchedule)
  }, [dailyAffirmationSchedule])

  useEffect(() => {
    saveToStorage(
      AFFIRMATION_UPCOMING_STORAGE_KEY,
      upcomingAffirmationSchedules,
    )
  }, [upcomingAffirmationSchedules])

  // Debounced sync of upcoming Reminders + continuous Affirmation cycle config to Web Push worker
  useEffect(() => {
    if (!pushSubscribed || !pushConfigured) return
    markPendingPushSync(true)
    const timer = window.setTimeout(() => {
      void flushPushSyncRef.current(false)
    }, 450)
    return () => window.clearTimeout(timer)
  }, [
    pushSubscribed,
    pushConfigured,
    notificationsEnabled,
    reminders,
    tasks,
    goals,
    affirmations,
    affirmationSettings,
    upcomingAffirmationSchedules,
  ])

  // Flush un-debounced push queue changes with fetch keepalive if the user closes the tab immediately
  useEffect(() => {
    const handlePageHide = () => {
      if (!hasPendingPushSyncRef.current) return
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        savePendingPushSyncFlag(true)
        return
      }
      void flushPushSyncRef.current(true)
    }
    window.addEventListener('pagehide', handlePageHide)
    return () => window.removeEventListener('pagehide', handlePageHide)
  }, [])

  useEffect(() => {
    saveToStorage(HABITS_STORAGE_KEY, habits)
  }, [habits])

  useEffect(() => {
    saveToStorage(GROWTH_ENTRIES_STORAGE_KEY, growthEntries)
  }, [growthEntries])

  useEffect(() => {
    saveToStorage(NOTIFICATIONS_ENABLED_STORAGE_KEY, notificationsEnabled)
  }, [notificationsEnabled])

  // Keep latest state accessible inside background timers
  const latestRef = useRef({
    tasks,
    goals,
    reminders,
    affirmations,
    affirmationSettings,
    dailyAffirmationSchedule,
    upcomingAffirmationSchedules,
    pushSubscribed,
    pushConfigured,
    focusSettings,
    focusTimer,
    notificationsEnabled,
    notificationPermission,
  })
  useEffect(() => {
    latestRef.current = {
      tasks,
      goals,
      reminders,
      affirmations,
      affirmationSettings,
      dailyAffirmationSchedule,
      upcomingAffirmationSchedules,
      pushSubscribed,
      pushConfigured,
      focusSettings,
      focusTimer,
      notificationsEnabled,
      notificationPermission,
    }
  }, [
    tasks,
    goals,
    reminders,
    affirmations,
    affirmationSettings,
    dailyAffirmationSchedule,
    upcomingAffirmationSchedules,
    pushSubscribed,
    pushConfigured,
    focusSettings,
    focusTimer,
    notificationsEnabled,
    notificationPermission,
  ])

  const dispatchBrowserNotification = (
    title: string,
    body: string,
    tag?: string,
  ) => {
    const {
      notificationsEnabled: enabled,
      notificationPermission: permission,
    } = latestRef.current
    if (!enabled || permission !== 'granted') return
    if (typeof window === 'undefined' || !('Notification' in window)) return

    const swReg = swRegistrationRef.current
    if (swReg && typeof swReg.showNotification === 'function') {
      swReg
        .showNotification(title, {
          body,
          tag,
          icon: '/favicon.svg',
        })
        .catch(() => {
          try {
            new Notification(title, { body, tag })
          } catch {
            // Ignore browser notification errors
          }
        })
      return
    }

    try {
      new Notification(title, { body, tag })
    } catch {
      // Ignore browser notification errors
    }
  }

  // Reminder due checker
  useEffect(() => {
    const checkDueReminders = () => {
      const now = new Date()
      setNowTimestamp(now.getTime())

      const {
        tasks: curTasks,
        goals: curGoals,
        reminders: curReminders,
        affirmations: curAffirmations,
        affirmationSettings: curAffSettings,
        dailyAffirmationSchedule: curAffSchedule,
        upcomingAffirmationSchedules: curUpcoming,
        pushSubscribed: curPushSub,
        pushConfigured: curPushConf,
        notificationsEnabled: curEnabled,
      } = latestRef.current

      const todayStr = getTodayDateString()
      const nowMinutes = now.getHours() * 60 + now.getMinutes()
      const seedSchedule =
        curAffSchedule.date === todayStr
          ? curAffSchedule
          : curUpcoming[todayStr] ?? curAffSchedule
      const syncedSchedule = syncDailyAffirmationSchedule(
        seedSchedule,
        curAffirmations,
        curAffSettings,
        todayStr,
        {
          nowMinutes,
          startCycleIndex:
            curAffSchedule.date === todayStr
              ? curAffSchedule.startCycleIndex
              : curUpcoming[todayStr]?.startCycleIndex ??
                curAffSchedule.nextCycleIndex,
        },
      )
      const scheduleNeedsSync = !areAffirmationSchedulesEqual(
        curAffSchedule,
        syncedSchedule,
      )

      // When Web Push is active and online, wait 2 minutes so the Cloudflare Worker push fires
      // first through the Service Worker without duplicate alerts on open tabs.
      const online = typeof navigator === 'undefined' ? true : navigator.onLine
      const localFallbackDelayMs =
        curPushSub && curPushConf && online ? 2 * 60_000 : 0
      const {
        dueSlot,
        dueAffirmation,
        missedSlotKeys,
      } = evaluateAffirmationScheduleDue(
        syncedSchedule,
        curAffirmations,
        curAffSettings,
        now,
        todayStr,
        localFallbackDelayMs,
      )

      const missedSet = new Set(missedSlotKeys)
      const dueSlotKey = dueSlot ? getSlotKey(dueSlot) : null
      if (
        scheduleNeedsSync ||
        missedSet.size > 0 ||
        (curEnabled && dueSlot && dueAffirmation)
      ) {
        const firedAtIso = now.toISOString()
        const nextSlots = syncedSchedule.slots.map((slot) => {
          const slotKey = getSlotKey(slot)
          if (curEnabled && dueSlotKey && slotKey === dueSlotKey) {
            return {
              ...slot,
              status: 'delivered' as const,
              deliveredAt: firedAtIso,
            }
          }
          if (missedSet.has(slotKey)) {
            return {
              ...slot,
              status: 'missed' as const,
            }
          }
          return slot
        })

        const updatedSchedule: DailyAffirmationSchedule = {
          ...syncedSchedule,
          slots: nextSlots,
        }
        if (!areAffirmationSchedulesEqual(curAffSchedule, updatedSchedule)) {
          setDailyAffirmationSchedule(updatedSchedule)
          setUpcomingAffirmationSchedules((prev) =>
            syncUpcomingAffirmationSchedules(
              prev,
              updatedSchedule,
              curAffirmations,
              curAffSettings,
              todayStr,
            ),
          )
        }
      }

      if (!curEnabled) return

      const dueToNotify: { reminder: Reminder; title: string; body: string }[] =
        []

      for (const reminder of curReminders) {
        if (!reminder.enabled || reminder.completed || reminder.notifiedAt) {
          continue
        }
        if (!isReminderPastDue(reminder.date, reminder.time, now)) continue

        if (reminder.targetType === 'standalone') {
          const standaloneTitle = reminder.title || 'Reminder'
          dueToNotify.push({
            reminder,
            title: standaloneTitle,
            body:
              reminder.description ||
              formatReminderDateTime(reminder.date, reminder.time),
          })
        } else if (reminder.targetType === 'task') {
          const task = curTasks.find((t) => t.id === reminder.targetId)
          if (!task || isTaskCompleted(task)) continue
          dueToNotify.push({
            reminder,
            title: `Task reminder: ${task.title}`,
            body:
              reminder.description ||
              formatReminderDateTime(reminder.date, reminder.time),
          })
        } else {
          const goal = curGoals.find((g) => g.id === reminder.targetId)
          if (!goal || goal.status === 'completed') continue
          dueToNotify.push({
            reminder,
            title: `Goal reminder: ${goal.title}`,
            body:
              reminder.description ||
              formatReminderDateTime(reminder.date, reminder.time),
          })
        }
      }

      if (dueToNotify.length === 0 && (!dueSlot || !dueAffirmation)) return

      const firedAt = now.toISOString()

      if (dueToNotify.length > 0) {
        const firedIds = new Set(dueToNotify.map((item) => item.reminder.id))

        setReminders((prev) =>
          prev.map((r) =>
            firedIds.has(r.id) ? { ...r, notifiedAt: firedAt } : r,
          ),
        )

        setInAppAlerts((prev) => {
          const existingIds = new Set(prev.map((a) => a.reminderId))
          const additions: InAppAlert[] = dueToNotify
            .filter((item) => !existingIds.has(item.reminder.id))
            .map((item) => ({
              id: crypto.randomUUID(),
              reminderId: item.reminder.id,
              title: item.title,
              meta: item.body,
            }))
          return additions.length > 0 ? [...additions, ...prev] : prev
        })

        for (const item of dueToNotify) {
          dispatchBrowserNotification(item.title, item.body, item.reminder.id)
        }
      }

      if (dueSlot && dueAffirmation) {
        setAffirmations((prev) =>
          prev.map((a) =>
            a.id === dueAffirmation.id
              ? { ...a, notifiedAt: firedAt, notifiedDate: todayStr }
              : a,
          ),
        )

        setInAppAlerts((prev) => {
          const alertSlotKey = `${dueAffirmation.id}-${dueSlot.time}`
          if (prev.some((al) => al.affirmationId === alertSlotKey)) {
            return prev
          }
          return [
            {
              id: crypto.randomUUID(),
              affirmationId: alertSlotKey,
              title: 'Daily Affirmation',
              meta: `“${dueAffirmation.text}” · ${formatTime(dueSlot.time)}`,
            },
            ...prev,
          ]
        })

        dispatchBrowserNotification(
          'Daily Affirmation',
          dueAffirmation.text,
          `affirmation-${todayStr}-${dueSlot.time}-${dueAffirmation.id}`,
        )
      }
    }

    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === 'visible') {
        checkDueReminders()
      }
    }

    const initialTimer = window.setTimeout(checkDueReminders, 0)
    const interval = window.setInterval(checkDueReminders, 15000)
    window.addEventListener('focus', checkDueReminders)
    document.addEventListener('visibilitychange', handleVisibilityOrFocus)

    return () => {
      window.clearTimeout(initialTimer)
      window.clearInterval(interval)
      window.removeEventListener('focus', checkDueReminders)
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus)
    }
  }, [
    tasks.length,
    goals.length,
    reminders.length,
    affirmations.length,
    notificationsEnabled,
    notificationPermission,
  ])

  // Focus & Pomodoro accurate wall-clock ticker
  useEffect(() => {
    const syncFocusTimer = () => {
      const nowMs = Date.now()
      setNowTimestamp(nowMs)

      const {
        focusTimer: curTimer,
        focusSettings: curSettings,
        tasks: curTasks,
        goals: curGoals,
      } = latestRef.current

      if (curTimer.status !== 'running' || curTimer.endTimeMs === null) {
        return
      }

      if (nowMs < curTimer.endTimeMs) {
        return
      }

      const completedAtIso = new Date(curTimer.endTimeMs).toISOString()

      if (curTimer.mode === 'focus') {
        const linkedTitle =
          curTimer.targetType === 'task'
            ? curTasks.find((t) => t.id === curTimer.targetId)?.title
            : curTimer.targetType === 'goal'
              ? curGoals.find((g) => g.id === curTimer.targetId)?.title
              : undefined

        const durationMinutes = Math.max(
          1,
          Math.round(curTimer.durationSeconds / 60),
        )
        const session: FocusSession = {
          id: crypto.randomUUID(),
          durationMinutes,
          completedAt: completedAtIso,
          targetType: curTimer.targetType,
          targetId: curTimer.targetId || undefined,
          targetTitle: linkedTitle,
        }

        const nextCycleCount = curTimer.completedFocusInCycle + 1
        const nextMode: FocusMode =
          nextCycleCount % curSettings.longBreakInterval === 0
            ? 'long-break'
            : 'short-break'
        const nextDuration = getModeDurationSeconds(nextMode, curSettings)

        setFocusHistory((prev) => [session, ...prev])
        setFocusTimer({
          ...curTimer,
          mode: nextMode,
          status: 'idle',
          durationSeconds: nextDuration,
          remainingSeconds: nextDuration,
          endTimeMs: null,
          completedFocusInCycle: nextCycleCount,
        })

        const alertTitle = 'Focus session complete'
        const alertMeta =
          nextMode === 'long-break'
            ? `Logged ${durationMinutes}m · Long break ready`
            : `Logged ${durationMinutes}m · Short break ready`

        if (latestRef.current.notificationsEnabled) {
          setInAppAlerts((prev) => [
            {
              id: crypto.randomUUID(),
              title: alertTitle,
              meta: linkedTitle ? `${linkedTitle} · ${alertMeta}` : alertMeta,
            },
            ...prev,
          ])
          dispatchBrowserNotification(alertTitle, alertMeta, 'focus-complete')
        }
      } else {
        const nextDuration = getModeDurationSeconds('focus', curSettings)
        const nextCycleCount =
          curTimer.mode === 'long-break' ? 0 : curTimer.completedFocusInCycle

        setFocusTimer({
          ...curTimer,
          mode: 'focus',
          status: 'idle',
          durationSeconds: nextDuration,
          remainingSeconds: nextDuration,
          endTimeMs: null,
          completedFocusInCycle: nextCycleCount,
        })

        const alertTitle = 'Break finished'
        const alertMeta = 'Ready for your next focus session'

        if (latestRef.current.notificationsEnabled) {
          setInAppAlerts((prev) => [
            {
              id: crypto.randomUUID(),
              title: alertTitle,
              meta: alertMeta,
            },
            ...prev,
          ])
          dispatchBrowserNotification(alertTitle, alertMeta, 'break-complete')
        }
      }
    }

    const initialSync = window.setTimeout(syncFocusTimer, 0)
    if (focusTimer.status !== 'running') {
      return () => window.clearTimeout(initialSync)
    }

    const interval = window.setInterval(syncFocusTimer, 250)
    return () => {
      window.clearTimeout(initialSync)
      window.clearInterval(interval)
    }
  }, [focusTimer.status, focusTimer.endTimeMs])

  const focusRemainingSeconds =
    focusTimer.status === 'running' && focusTimer.endTimeMs !== null
      ? Math.max(0, Math.ceil((focusTimer.endTimeMs - nowTimestamp) / 1000))
      : focusTimer.remainingSeconds

  const focusSidebarBadge =
    focusTimer.status === 'running'
      ? formatCountdown(focusRemainingSeconds)
      : undefined

  useEffect(() => {
    document.title = focusSidebarBadge
      ? `${focusSidebarBadge} · GoalSpace`
      : 'GoalSpace'
  }, [focusSidebarBadge])

  const currentItem =
    NAV_ITEMS.find((item) => item.id === activeSection) ?? NAV_ITEMS[0]

  const nowDate = new Date(nowTimestamp)
  const dueReminderCount = reminders.filter((r) => {
    if (!r.enabled || r.completed || !isReminderPastDue(r.date, r.time, nowDate)) {
      return false
    }
    if (r.targetType === 'standalone') return true
    if (r.targetType === 'task') {
      const task = tasks.find((t) => t.id === r.targetId)
      return Boolean(task && !isTaskCompleted(task))
    }
    const goal = goals.find((g) => g.id === r.targetId)
    return Boolean(goal && goal.status !== 'completed')
  }).length

  const handleSelectSection = (section: NavSection) => {
    setActiveSection(section)
    setMobileNavOpen(false)
  }

  const handleToggleTheme = () => {
    setThemePreference(effectiveTheme === 'light' ? 'dark' : 'light')
  }

  // Tasks actions
  const handleAddTask = (draft: TaskDraft) => {
    const type = draft.type ?? 'specific-day'
    const newTask: Task = {
      id: crypto.randomUUID(),
      type,
      title: draft.title,
      description: draft.description,
      dueDate: type === 'specific-day' ? draft.dueDate : '',
      startDate: type === 'routine' ? draft.startDate || getTodayDateString() : undefined,
      paused: type === 'routine' ? draft.paused ?? false : undefined,
      priority: draft.priority,
      completed: false,
      completedDates: [],
      createdAt: new Date().toISOString(),
      startTime: draft.startTime,
      durationMinutes: draft.durationMinutes,
      goalId: draft.goalId,
    }
    setTasks((prev) => [newTask, ...prev])
  }

  const handleUpdateTask = (taskId: string, draft: TaskDraft) => {
    setTasks((prev) =>
      prev.map((task) => {
        if (task.id !== taskId) return task
        const nextType = draft.type ?? task.type
        const today = getTodayDateString()
        const completed =
          nextType === 'routine'
            ? task.completedDates.includes(today)
            : task.type === 'routine'
              ? Boolean(draft.dueDate && task.completedDates.includes(draft.dueDate))
              : task.completed

        return {
          ...task,
          ...draft,
          type: nextType,
          dueDate: nextType === 'specific-day' ? draft.dueDate : '',
          startDate:
            nextType === 'routine'
              ? draft.startDate ?? task.startDate ?? today
              : undefined,
          paused: nextType === 'routine' ? draft.paused ?? task.paused ?? false : undefined,
          goalId: draft.goalId || undefined,
          completed,
        }
      }),
    )
  }

  const handleUpdateTaskFields = (taskId: string, patch: Partial<Task>) => {
    setTasks((prev) =>
      prev.map((task) =>
        task.id === taskId ? { ...task, ...patch } : task,
      ),
    )
  }

  const handleToggleTaskComplete = (taskId: string, dateString?: string) => {
    setTasks((prev) =>
      prev.map((task) =>
        task.id === taskId
          ? toggleTaskCompletionForDate(task, dateString)
          : task,
      ),
    )
  }

  const handleDeleteTask = (taskId: string) => {
    setTasks((prev) => prev.filter((task) => task.id !== taskId))
    setReminders((prev) =>
      prev.filter(
        (r) => !(r.targetType === 'task' && r.targetId === taskId),
      ),
    )
    if (
      focusTimer.targetType === 'task' &&
      focusTimer.targetId === taskId
    ) {
      setFocusTimer((prev) => ({ ...prev, targetType: 'none', targetId: '' }))
    }
  }

  // Goals actions (also clears stale goalId links from tasks and reminders)
  const handleDeleteGoal = (goalId: string) => {
    setGoals((prev) => prev.filter((goal) => goal.id !== goalId))
    setTasks((prev) =>
      prev.map((task) =>
        task.goalId === goalId ? { ...task, goalId: undefined } : task,
      ),
    )
    setReminders((prev) =>
      prev.filter(
        (r) => !(r.targetType === 'goal' && r.targetId === goalId),
      ),
    )
    if (
      focusTimer.targetType === 'goal' &&
      focusTimer.targetId === goalId
    ) {
      setFocusTimer((prev) => ({ ...prev, targetType: 'none', targetId: '' }))
    }
  }

  // Notifications & Reminders actions
  const handleRequestNotificationPermission = async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      setNotificationPermission('unsupported')
      return
    }
    try {
      const result = await Notification.requestPermission()
      setNotificationPermission(result)
    } catch {
      setNotificationPermission(Notification.permission)
    }
  }

  const handleToggleNotificationsEnabled = () => {
    setNotificationsEnabled((prev) => !prev)
  }

  const handleEnableWebPush = async () => {
    setPushBusy(true)
    setPushErrorMessage('')
    setPushStatusMessage('')
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setPushErrorMessage(
        'You are currently offline. Reconnect to the internet to subscribe this device to Background Push.',
      )
      setPushBusy(false)
      return
    }
    try {
      await subscribeDeviceToWebPush(swRegistrationRef.current)
      setNotificationPermission(getInitialNotificationPermission())
      setPushSubscribed(true)
      const { jobs, cycleConfig } = buildPushSyncBundle({
        notificationsEnabled,
        reminders,
        tasks,
        goals,
        affirmations,
        affirmationSettings,
        upcomingSchedules: upcomingAffirmationSchedules,
      })
      const syncRes = await syncPushQueueToBackend(jobs, cycleConfig)
      if (syncRes.ok) {
        markPendingPushSync(false)
        setPushQueuedCount(syncRes.queuedCount)
      } else {
        markPendingPushSync(true)
      }
      setPushStatusMessage(
        'Background Web Push enabled for this device. Use "Send test push" to verify real delivery.',
      )
    } catch (err) {
      setNotificationPermission(getInitialNotificationPermission())
      setPushErrorMessage(
        err instanceof Error
          ? err.message
          : 'Failed to subscribe this device to Web Push.',
      )
    } finally {
      setPushBusy(false)
    }
  }

  const handleDisableWebPush = async () => {
    setPushBusy(true)
    setPushErrorMessage('')
    setPushStatusMessage('')
    try {
      await unsubscribeDeviceFromWebPush(swRegistrationRef.current)
      markPendingPushSync(false)
      setPushSubscribed(false)
      setPushQueuedCount(0)
      setPushStatusMessage('Background Web Push disabled for this device.')
    } catch (err) {
      setPushErrorMessage(
        err instanceof Error ? err.message : 'Failed to disable Web Push.',
      )
    } finally {
      setPushBusy(false)
    }
  }

  const handleSendTestPush = async () => {
    setPushBusy(true)
    setPushErrorMessage('')
    setPushStatusMessage('')
    const currentPerm = getInitialNotificationPermission()
    setNotificationPermission(currentPerm)
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setPushErrorMessage(
        'You are offline. Reconnect to the internet to send a test push notification.',
      )
      setPushBusy(false)
      return
    }
    try {
      const outcome = await runTestPushWithRecovery({
        permission: currentPerm,
        hasSwRegistration: Boolean(swRegistrationRef.current),
        sendTest: () => sendTestPushNotification(),
        recover: async (rotateExpiredSubscription) => {
          setPushSubscribed(false)
          setPushQueuedCount(0)
          return recoverServerPushSubscription({ rotateExpiredSubscription })
        },
      })
      if (outcome.resetSubscription) {
        setPushSubscribed(false)
        setPushQueuedCount(0)
      }
      if (outcome.ok) {
        setPushStatusMessage(outcome.statusMessage)
      } else if (outcome.errorMessage) {
        setPushErrorMessage(outcome.errorMessage)
      }
    } catch (err) {
      setPushErrorMessage(
        err instanceof Error ? err.message : 'Network error sending test push.',
      )
    } finally {
      setPushBusy(false)
    }
  }

  const handleAddReminder = (draft: ReminderDraft) => {
    const newReminder: Reminder = {
      id: crypto.randomUUID(),
      ...draft,
      completed: false,
      createdAt: new Date().toISOString(),
    }
    setReminders((prev) => [newReminder, ...prev])
  }

  const handleUpdateReminder = (
    reminderId: string,
    draft: ReminderDraft,
  ) => {
    setReminders((prev) =>
      prev.map((r) =>
        r.id === reminderId
          ? {
              ...r,
              ...draft,
              notifiedAt:
                r.date !== draft.date || r.time !== draft.time || !r.enabled
                  ? undefined
                  : r.notifiedAt,
            }
          : r,
      ),
    )
  }

  const handleToggleReminder = (reminderId: string) => {
    setReminders((prev) =>
      prev.map((r) =>
        r.id === reminderId
          ? {
              ...r,
              enabled: !r.enabled,
              notifiedAt: !r.enabled ? undefined : r.notifiedAt,
            }
          : r,
      ),
    )
  }

  const handleToggleReminderCompleted = (reminderId: string) => {
    setReminders((prev) =>
      prev.map((r) =>
        r.id === reminderId
          ? {
              ...r,
              completed: !r.completed,
              completedAt: !r.completed ? new Date().toISOString() : undefined,
            }
          : r,
      ),
    )
    setInAppAlerts((prev) => prev.filter((a) => a.reminderId !== reminderId))
  }

  const handleDeleteReminder = (reminderId: string) => {
    setReminders((prev) => prev.filter((r) => r.id !== reminderId))
    setInAppAlerts((prev) => prev.filter((a) => a.reminderId !== reminderId))
  }

  const handleSetReminderForItem = (
    targetType: ReminderTargetType,
    targetId: string,
  ) => {
    setPrefillReminderTarget({ targetType, targetId })
    setActiveSection('reminders')
    setMobileNavOpen(false)
  }

  const handleDismissAlert = (alertId: string) => {
    setInAppAlerts((prev) => prev.filter((a) => a.id !== alertId))
  }

  // Focus & Pomodoro actions
  const handleStartOrResumeFocus = () => {
    const nowMs = Date.now()
    setNowTimestamp(nowMs)
    setFocusTimer((prev) => {
      if (prev.status === 'running') return prev
      const secondsLeft =
        prev.remainingSeconds > 0 ? prev.remainingSeconds : prev.durationSeconds
      return {
        ...prev,
        status: 'running',
        remainingSeconds: secondsLeft,
        endTimeMs: nowMs + secondsLeft * 1000,
      }
    })
  }

  const handlePauseFocus = () => {
    const nowMs = Date.now()
    setNowTimestamp(nowMs)
    setFocusTimer((prev) => {
      if (prev.status !== 'running' || prev.endTimeMs === null) return prev
      const secondsLeft = Math.max(
        0,
        Math.ceil((prev.endTimeMs - nowMs) / 1000),
      )
      return {
        ...prev,
        status: 'paused',
        remainingSeconds: secondsLeft,
        endTimeMs: null,
      }
    })
  }

  const handleResetFocus = () => {
    setFocusTimer((prev) => {
      const durationSeconds = getModeDurationSeconds(prev.mode, focusSettings)
      return {
        ...prev,
        status: 'idle',
        durationSeconds,
        remainingSeconds: durationSeconds,
        endTimeMs: null,
      }
    })
  }

  const handleSelectFocusMode = (mode: FocusMode) => {
    const durationSeconds = getModeDurationSeconds(mode, focusSettings)
    setFocusTimer((prev) => ({
      ...prev,
      mode,
      status: 'idle',
      durationSeconds,
      remainingSeconds: durationSeconds,
      endTimeMs: null,
    }))
  }

  const handleUpdateFocusTarget = (
    targetType: FocusTargetType,
    targetId: string,
  ) => {
    setFocusTimer((prev) => ({
      ...prev,
      targetType,
      targetId,
    }))
  }

  const handleUpdateFocusSettings = (nextSettings: FocusSettings) => {
    setFocusSettings(nextSettings)
    setFocusTimer((prev) => {
      if (prev.status !== 'idle') return prev
      const durationSeconds = getModeDurationSeconds(prev.mode, nextSettings)
      return {
        ...prev,
        durationSeconds,
        remainingSeconds: durationSeconds,
      }
    })
  }

  const handleClearFocusHistory = () => {
    setFocusHistory([])
  }

  // Vision Board & Affirmations actions
  const persistVisionItems = (nextItems: VisionItem[]) => {
    if (saveToStorage(VISION_ITEMS_STORAGE_KEY, nextItems)) {
      setVisionItems(nextItems)
      setVisionStorageError('')
      return true
    }
    setVisionStorageError(
      'Could not save image because local browser storage is full. Try removing an older item or uploading a smaller image.',
    )
    return false
  }

  const handleAddVisionItem = (draft: VisionItemDraft) => {
    const newItem: VisionItem = {
      id: crypto.randomUUID(),
      ...draft,
      createdAt: new Date().toISOString(),
    }
    persistVisionItems([newItem, ...visionItems])
  }

  const handleUpdateVisionItem = (
    itemId: string,
    draft: VisionItemDraft,
  ) => {
    persistVisionItems(
      visionItems.map((item) =>
        item.id === itemId ? { ...item, ...draft } : item,
      ),
    )
  }

  const handleDeleteVisionItem = (itemId: string) => {
    persistVisionItems(visionItems.filter((item) => item.id !== itemId))
  }

  const syncScheduleNow = (
    nextAffirmations: Affirmation[],
    nextSettings: AffirmationSettings,
    options?: {
      forceRebuild?: boolean
      baseSchedule?: DailyAffirmationSchedule | null
    },
  ) => {
    const now = new Date()
    const todayStr = getTodayDateString()
    const nowMinutes = now.getHours() * 60 + now.getMinutes()
    const base =
      options?.baseSchedule !== undefined
        ? options.baseSchedule
        : dailyAffirmationSchedule
    const nextTodaySchedule = syncDailyAffirmationSchedule(
      base,
      nextAffirmations,
      nextSettings,
      todayStr,
      {
        nowMinutes,
        forceRebuild: options?.forceRebuild ?? true,
        startCycleIndex: base?.startCycleIndex,
      },
    )
    setDailyAffirmationSchedule(nextTodaySchedule)
    setUpcomingAffirmationSchedules((prev) =>
      syncUpcomingAffirmationSchedules(
        options?.forceRebuild ? {} : prev,
        nextTodaySchedule,
        nextAffirmations,
        nextSettings,
        todayStr,
        6,
        { forceRebuild: options?.forceRebuild ?? true },
      ),
    )
  }

  const handleAddAffirmation = (draft: AffirmationDraft) => {
    const scheduleMode = draft.scheduleMode ?? 'daily'
    const newAffirmation: Affirmation = {
      id: crypto.randomUUID(),
      text: draft.text,
      scheduleMode,
      scheduledDate: draft.scheduledDate,
      paused: Boolean(draft.paused),
      notifyEnabled:
        scheduleMode === 'specific-date'
          ? Boolean(draft.notifyEnabled && draft.notifyTime)
          : false,
      notifyTime:
        scheduleMode === 'specific-date' ? draft.notifyTime : undefined,
      createdAt: new Date().toISOString(),
    }
    const nextAffirmations = [newAffirmation, ...affirmations]
    setAffirmations(nextAffirmations)
    syncScheduleNow(nextAffirmations, affirmationSettings)
  }

  const handleUpdateAffirmation = (
    affirmationId: string,
    draft: AffirmationDraft,
  ) => {
    const nextAffirmations = affirmations.map((a) => {
      if (a.id !== affirmationId) return a
      const nextMode = draft.scheduleMode ?? a.scheduleMode ?? 'daily'
      const scheduleChanged =
        (a.scheduleMode ?? 'daily') !== nextMode ||
        a.scheduledDate !== draft.scheduledDate ||
        a.notifyTime !== draft.notifyTime
      return {
        ...a,
        text: draft.text,
        scheduleMode: nextMode,
        scheduledDate: draft.scheduledDate,
        notifyEnabled:
          nextMode === 'specific-date'
            ? Boolean(draft.notifyEnabled && draft.notifyTime)
            : false,
        notifyTime: nextMode === 'specific-date' ? draft.notifyTime : undefined,
        notifiedAt: scheduleChanged ? undefined : a.notifiedAt,
        notifiedDate: scheduleChanged ? undefined : a.notifiedDate,
      }
    })
    setAffirmations(nextAffirmations)
    syncScheduleNow(nextAffirmations, affirmationSettings)
  }

  const handleToggleAffirmationPaused = (affirmationId: string) => {
    const nextAffirmations = affirmations.map((a) =>
      a.id === affirmationId ? { ...a, paused: !a.paused } : a,
    )
    setAffirmations(nextAffirmations)
    syncScheduleNow(nextAffirmations, affirmationSettings)
  }

  const handleDeleteAffirmation = (affirmationId: string) => {
    const nextAffirmations = affirmations.filter((a) => a.id !== affirmationId)
    setAffirmations(nextAffirmations)
    setInAppAlerts((prev) =>
      prev.filter((al) => al.affirmationId !== affirmationId),
    )
    syncScheduleNow(nextAffirmations, affirmationSettings)
  }

  const handleUpdateAffirmationSettings = (
    patch: Partial<AffirmationSettings>,
  ) => {
    const nextSettings: AffirmationSettings = {
      ...affirmationSettings,
      ...patch,
    }
    setAffirmationSettings(nextSettings)
    syncScheduleNow(affirmations, nextSettings)
  }

  const handlePromotePastOverridesToDaily = () => {
    const todayStr = getTodayDateString()
    const nextAffirmations = affirmations.map((a) =>
      isAffirmationDateOverride(a) && a.scheduledDate < todayStr
        ? {
            ...a,
            scheduleMode: 'daily' as const,
            notifyEnabled: false,
            notifyTime: undefined,
          }
        : a,
    )
    setAffirmations(nextAffirmations)
    syncScheduleNow(nextAffirmations, affirmationSettings, {
      forceRebuild: true,
    })
  }

  const handleRegenerateAffirmationSchedule = () => {
    syncScheduleNow(affirmations, affirmationSettings, {
      forceRebuild: true,
    })
  }

  // Habits & Personal Growth actions
  const handleAddHabit = (draft: HabitDraft) => {
    const newHabit: Habit = {
      id: crypto.randomUUID(),
      ...draft,
      completedDates: [],
      createdAt: new Date().toISOString(),
    }
    setHabits((prev) => [newHabit, ...prev])
  }

  const handleUpdateHabit = (habitId: string, draft: HabitDraft) => {
    setHabits((prev) =>
      prev.map((h) => (h.id === habitId ? { ...h, ...draft } : h)),
    )
  }

  const handleDeleteHabit = (habitId: string) => {
    setHabits((prev) => prev.filter((h) => h.id !== habitId))
  }

  const handleToggleHabitDate = (habitId: string, dateString: string) => {
    setHabits((prev) =>
      prev.map((habit) => {
        if (habit.id !== habitId) return habit
        const exists = habit.completedDates.includes(dateString)
        const nextDates = exists
          ? habit.completedDates.filter((d) => d !== dateString)
          : [...habit.completedDates, dateString].sort()
        return { ...habit, completedDates: nextDates }
      }),
    )
  }

  const handleAddGrowthEntry = (draft: GrowthEntryDraft) => {
    const newEntry: GrowthEntry = {
      id: crypto.randomUUID(),
      ...draft,
      createdAt: new Date().toISOString(),
    }
    setGrowthEntries((prev) => [newEntry, ...prev])
  }

  const handleUpdateGrowthEntry = (
    entryId: string,
    draft: GrowthEntryDraft,
  ) => {
    setGrowthEntries((prev) =>
      prev.map((entry) =>
        entry.id === entryId ? { ...entry, ...draft } : entry,
      ),
    )
  }

  const handleDeleteGrowthEntry = (entryId: string) => {
    setGrowthEntries((prev) => prev.filter((entry) => entry.id !== entryId))
  }

  // Backup, Restore, Export & Reset
  const handleExportJsonBackup = () => {
    const payload: WorkspaceBackup = {
      version: 1,
      exportedAt: new Date().toISOString(),
      themePreference,
      notificationsEnabled,
      profile,
      tasks,
      goals,
      reminders,
      focusSettings,
      focusHistory,
      visionItems,
      affirmations,
      affirmationSettings,
      affirmationSchedule: dailyAffirmationSchedule,
      habits,
      growthEntries,
    }
    downloadTextFile(
      `goalspace-backup-${getTodayDateString()}.json`,
      JSON.stringify(payload, null, 2),
      'application/json',
    )
  }

  const handleExportTasksCsv = () => {
    const csv = buildTasksCsv(tasks, goals)
    downloadTextFile(
      `goalspace-tasks-${getTodayDateString()}.csv`,
      csv,
      'text/csv;charset=utf-8',
    )
  }

  const handleRestoreBackup = (rawJson: string) => {
    const backup = parseWorkspaceBackup(rawJson)

    if (!saveToStorage(VISION_ITEMS_STORAGE_KEY, backup.visionItems)) {
      throw new Error(
        'Not enough browser storage space to restore all vision board images.',
      )
    }

    setThemePreference(backup.themePreference)
    setNotificationsEnabled(backup.notificationsEnabled)
    setProfile(backup.profile)
    setTasks(backup.tasks)
    setGoals(backup.goals)
    setReminders(backup.reminders)
    setFocusSettings(backup.focusSettings)
    setFocusTimer(createInitialFocusTimer(backup.focusSettings))
    setFocusHistory(backup.focusHistory)
    setVisionItems(backup.visionItems)
    setVisionStorageError('')
    setAffirmations(backup.affirmations)
    const restoredAffSettings =
      backup.affirmationSettings ?? DEFAULT_AFFIRMATION_SETTINGS
    setAffirmationSettings(restoredAffSettings)
    syncScheduleNow(backup.affirmations, restoredAffSettings, {
      forceRebuild: false,
      baseSchedule: backup.affirmationSchedule ?? null,
    })
    setHabits(backup.habits)
    setGrowthEntries(backup.growthEntries)
    setInAppAlerts([])
    setPrefillReminderTarget(null)
  }

  const handleResetAllData = () => {
    saveToStorage(VISION_ITEMS_STORAGE_KEY, [])
    setProfile(DEFAULT_PROFILE)
    setTasks([])
    setGoals([])
    setReminders([])
    setFocusSettings(DEFAULT_FOCUS_SETTINGS)
    setFocusTimer(createInitialFocusTimer(DEFAULT_FOCUS_SETTINGS))
    setFocusHistory([])
    setVisionItems([])
    setVisionStorageError('')
    setAffirmations([])
    setAffirmationSettings(DEFAULT_AFFIRMATION_SETTINGS)
    syncScheduleNow([], DEFAULT_AFFIRMATION_SETTINGS, { baseSchedule: null })
    setHabits([])
    setGrowthEntries([])
    setInAppAlerts([])
    setPrefillReminderTarget(null)
  }

  return (
    <div className="app-shell">
      <Sidebar
        items={NAV_ITEMS}
        activeSection={activeSection}
        isOpen={mobileNavOpen}
        dueReminderCount={dueReminderCount}
        focusBadge={focusSidebarBadge}
        onSelect={handleSelectSection}
        onClose={() => setMobileNavOpen(false)}
      />

      <div className="workspace">
        <Header
          title={currentItem.label}
          theme={effectiveTheme}
          profile={profile}
          onToggleTheme={handleToggleTheme}
          onOpenMenu={() => setMobileNavOpen(true)}
          onOpenProfile={() => handleSelectSection('profile')}
        />

        <main className="main-content">
          {inAppAlerts.length > 0 && (
            <div className="in-app-alerts" role="status" aria-live="polite">
              {inAppAlerts.map((alert) => (
                <div key={alert.id} className="in-app-alert">
                  <div className="in-app-alert-content">
                    <BellIcon size={16} />
                    <div>
                      <span className="in-app-alert-title">{alert.title}</span>{' '}
                      <span className="in-app-alert-meta">· {alert.meta}</span>
                    </div>
                  </div>
                  <div className="in-app-alert-actions">
                    {alert.reminderId && activeSection !== 'reminders' && (
                      <button
                        type="button"
                        className="in-app-alert-btn"
                        onClick={() => handleSelectSection('reminders')}
                      >
                        View
                      </button>
                    )}
                    {alert.affirmationId && activeSection !== 'vision' && (
                      <button
                        type="button"
                        className="in-app-alert-btn"
                        onClick={() => handleSelectSection('vision')}
                      >
                        View
                      </button>
                    )}
                    <button
                      type="button"
                      className="in-app-alert-btn"
                      onClick={() => handleDismissAlert(alert.id)}
                    >
                      Dismiss
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {activeSection === 'home' ? (
            <HomeView
              profile={profile}
              affirmations={affirmations}
              affirmationSettings={affirmationSettings}
              affirmationSchedule={dailyAffirmationSchedule}
              tasks={tasks}
              goals={goals}
              habits={habits}
              onNavigate={handleSelectSection}
            />
          ) : activeSection === 'planner' ? (
            <PlannerView
              tasks={tasks}
              goals={goals}
              reminders={reminders}
              affirmations={affirmations}
              onAddTask={handleAddTask}
              onToggleComplete={handleToggleTaskComplete}
              onUpdateTaskFields={handleUpdateTaskFields}
              onSetReminder={handleSetReminderForItem}
            />
          ) : activeSection === 'tasks' ? (
            <TasksView
              tasks={tasks}
              goals={goals}
              reminders={reminders}
              onAddTask={handleAddTask}
              onUpdateTask={handleUpdateTask}
              onUpdateTaskFields={handleUpdateTaskFields}
              onToggleComplete={handleToggleTaskComplete}
              onDeleteTask={handleDeleteTask}
              onSetReminder={handleSetReminderForItem}
            />
          ) : activeSection === 'goals' ? (
            <GoalsView
              goals={goals}
              tasks={tasks}
              reminders={reminders}
              setGoals={setGoals}
              onDeleteGoal={handleDeleteGoal}
              onSetReminder={handleSetReminderForItem}
              onToggleTaskComplete={handleToggleTaskComplete}
              onUnlinkTask={(taskId) =>
                handleUpdateTaskFields(taskId, { goalId: undefined })
              }
            />
          ) : activeSection === 'matrix' ? (
            <MatrixView
              tasks={tasks}
              goals={goals}
              onToggleComplete={handleToggleTaskComplete}
              onUpdateTaskFields={handleUpdateTaskFields}
            />
          ) : activeSection === 'reminders' ? (
            <RemindersView
              reminders={reminders}
              tasks={tasks}
              goals={goals}
              notificationsEnabled={notificationsEnabled}
              notificationPermission={notificationPermission}
              pushSupported={pushSupported}
              pushConfigured={pushConfigured}
              pushSubscribed={pushSubscribed}
              pushBusy={pushBusy}
              pushQueuedCount={pushQueuedCount}
              pushStatusMessage={pushStatusMessage}
              pushErrorMessage={pushErrorMessage}
              isOnline={isOnline}
              prefillTarget={prefillReminderTarget}
              onClearPrefill={() => setPrefillReminderTarget(null)}
              onToggleNotificationsEnabled={handleToggleNotificationsEnabled}
              onRequestPermission={handleRequestNotificationPermission}
              onEnableWebPush={handleEnableWebPush}
              onDisableWebPush={handleDisableWebPush}
              onSendTestPush={handleSendTestPush}
              onAddReminder={handleAddReminder}
              onUpdateReminder={handleUpdateReminder}
              onToggleReminder={handleToggleReminder}
              onToggleReminderCompleted={handleToggleReminderCompleted}
              onDeleteReminder={handleDeleteReminder}
            />
          ) : activeSection === 'focus' ? (
            <FocusView
              timer={focusTimer}
              settings={focusSettings}
              history={focusHistory}
              tasks={tasks}
              goals={goals}
              remainingSeconds={focusRemainingSeconds}
              onStartOrResume={handleStartOrResumeFocus}
              onPause={handlePauseFocus}
              onReset={handleResetFocus}
              onSelectMode={handleSelectFocusMode}
              onUpdateTarget={handleUpdateFocusTarget}
              onUpdateSettings={handleUpdateFocusSettings}
              onClearHistory={handleClearFocusHistory}
            />
          ) : activeSection === 'vision' ? (
            <VisionView
              visionItems={visionItems}
              affirmations={affirmations}
              affirmationSettings={affirmationSettings}
              affirmationSchedule={dailyAffirmationSchedule}
              storageError={visionStorageError}
              notificationsEnabled={notificationsEnabled}
              onAddVisionItem={handleAddVisionItem}
              onUpdateVisionItem={handleUpdateVisionItem}
              onDeleteVisionItem={handleDeleteVisionItem}
              onAddAffirmation={handleAddAffirmation}
              onUpdateAffirmation={handleUpdateAffirmation}
              onToggleAffirmationPaused={handleToggleAffirmationPaused}
              onDeleteAffirmation={handleDeleteAffirmation}
              onToggleAffirmationNotificationsPaused={() =>
                handleUpdateAffirmationSettings({
                  notificationsPaused: !affirmationSettings.notificationsPaused,
                })
              }
              onUpdateAffirmationInterval={(intervalMinutes) =>
                handleUpdateAffirmationSettings({ intervalMinutes })
              }
              onPromotePastOverridesToDaily={handlePromotePastOverridesToDaily}
              onRegenerateAffirmationSchedule={
                handleRegenerateAffirmationSchedule
              }
              onOpenSettings={() => handleSelectSection('settings')}
            />
          ) : activeSection === 'habits' ? (
            <HabitsView
              habits={habits}
              growthEntries={growthEntries}
              onAddHabit={handleAddHabit}
              onUpdateHabit={handleUpdateHabit}
              onDeleteHabit={handleDeleteHabit}
              onToggleHabitDate={handleToggleHabitDate}
              onAddGrowthEntry={handleAddGrowthEntry}
              onUpdateGrowthEntry={handleUpdateGrowthEntry}
              onDeleteGrowthEntry={handleDeleteGrowthEntry}
            />
          ) : activeSection === 'progress' ? (
            <ProgressView
              tasks={tasks}
              goals={goals}
              focusHistory={focusHistory}
              habits={habits}
              growthEntries={growthEntries}
              onNavigate={handleSelectSection}
            />
          ) : activeSection === 'profile' ? (
            <ProfileView
              key={JSON.stringify(profile)}
              profile={profile}
              tasks={tasks}
              goals={goals}
              focusHistory={focusHistory}
              habits={habits}
              growthEntries={growthEntries}
              onSaveProfile={setProfile}
            />
          ) : (
            <SettingsView
              themePreference={themePreference}
              notificationsEnabled={notificationsEnabled}
              notificationPermission={notificationPermission}
              pushSupported={pushSupported}
              pushConfigured={pushConfigured}
              pushSubscribed={pushSubscribed}
              pushBusy={pushBusy}
              pushQueuedCount={pushQueuedCount}
              pushStatusMessage={pushStatusMessage}
              pushErrorMessage={pushErrorMessage}
              isOnline={isOnline}
              affirmationSettings={affirmationSettings}
              affirmationSchedule={dailyAffirmationSchedule}
              dataSummary={{
                tasks: tasks.length,
                goals: goals.length,
                reminders: reminders.length,
                focusSessions: focusHistory.length,
                visionItems: visionItems.length,
                affirmations: affirmations.length,
                habits: habits.length,
                growthEntries: growthEntries.length,
              }}
              onChangeThemePreference={setThemePreference}
              onToggleNotificationsEnabled={handleToggleNotificationsEnabled}
              onRequestNotificationPermission={
                handleRequestNotificationPermission
              }
              onEnableWebPush={handleEnableWebPush}
              onDisableWebPush={handleDisableWebPush}
              onSendTestPush={handleSendTestPush}
              onUpdateAffirmationSettings={handleUpdateAffirmationSettings}
              onRegenerateAffirmationSchedule={
                handleRegenerateAffirmationSchedule
              }
              onExportJsonBackup={handleExportJsonBackup}
              onExportTasksCsv={handleExportTasksCsv}
              onRestoreBackup={handleRestoreBackup}
              onResetAllData={handleResetAllData}
            />
          )}
        </main>
      </div>
    </div>
  )
}
