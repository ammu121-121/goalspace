import { useRef, useState, type ChangeEvent } from 'react'
import type { ThemePreference } from '../types/navigation'
import type {
  AffirmationSettings,
  DailyAffirmationSchedule,
} from '../types/vision'
import {
  DEFAULT_AFFIRMATION_SETTINGS,
  formatIntervalLabel,
  isValidAffirmationWindow,
  MAX_AFFIRMATION_INTERVAL_MINUTES,
  MIN_AFFIRMATION_INTERVAL_MINUTES,
  normalizeAffirmationInterval,
} from '../utils/affirmation'
import { formatTime, getTodayDateString } from '../utils/date'
import type { NotificationPermissionState } from './RemindersView'
import {
  DownloadIcon,
  MoonIcon,
  ResetIcon,
  SunIcon,
  UploadIcon,
} from './Icons'
import './SettingsView.css'

interface SettingsViewProps {
  themePreference: ThemePreference
  notificationsEnabled: boolean
  notificationPermission: NotificationPermissionState
  pushSupported: boolean
  pushConfigured: boolean
  pushEnvConfigured: boolean
  pushApiUrl: string
  pushSubscribed: boolean
  pushBusy: boolean
  pushQueuedCount: number | null
  pushStatusMessage: string
  pushErrorMessage: string
  isOnline: boolean
  affirmationSettings: AffirmationSettings
  affirmationSchedule: DailyAffirmationSchedule
  dataSummary: {
    tasks: number
    goals: number
    reminders: number
    focusSessions: number
    visionItems: number
    affirmations: number
    habits: number
    growthEntries: number
  }
  onChangeThemePreference: (pref: ThemePreference) => void
  onToggleNotificationsEnabled: () => void
  onRequestNotificationPermission: () => Promise<void>
  onSavePushApiUrl: (url: string) => void
  onEnableWebPush: () => Promise<void>
  onDisableWebPush: () => Promise<void>
  onSendTestPush: () => Promise<void>
  onUpdateAffirmationSettings: (patch: Partial<AffirmationSettings>) => void
  onRegenerateAffirmationSchedule: () => void
  onExportJsonBackup: () => void
  onExportTasksCsv: () => void
  onRestoreBackup: (rawJson: string) => void
  onResetAllData: () => void
}

const THEME_OPTIONS: { id: ThemePreference; label: string; hint: string }[] = [
  { id: 'light', label: 'Light', hint: 'Bright workspace surface' },
  { id: 'dark', label: 'Dark', hint: 'Low-glare dark workspace' },
  { id: 'system', label: 'System', hint: 'Match device appearance' },
]

export function SettingsView({
  themePreference,
  notificationsEnabled,
  notificationPermission,
  pushSupported,
  pushConfigured,
  pushEnvConfigured,
  pushApiUrl,
  pushSubscribed,
  pushBusy,
  pushQueuedCount,
  pushStatusMessage,
  pushErrorMessage,
  isOnline,
  affirmationSettings,
  affirmationSchedule,
  dataSummary,
  onChangeThemePreference,
  onToggleNotificationsEnabled,
  onRequestNotificationPermission,
  onSavePushApiUrl,
  onEnableWebPush,
  onDisableWebPush,
  onSendTestPush,
  onUpdateAffirmationSettings,
  onRegenerateAffirmationSchedule,
  onExportJsonBackup,
  onExportTasksCsv,
  onRestoreBackup,
  onResetAllData,
}: SettingsViewProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const [isRestoring, setIsRestoring] = useState(false)
  const [statusMessage, setStatusMessage] = useState('')
  const [errorMessage, setErrorMessage] = useState('')
  const [confirmingReset, setConfirmingReset] = useState(false)
  const [draftStart, setDraftStart] = useState(affirmationSettings.windowStart)
  const [draftEnd, setDraftEnd] = useState(affirmationSettings.windowEnd)
  const [draftInterval, setDraftInterval] = useState(
    String(
      normalizeAffirmationInterval(affirmationSettings.intervalMinutes),
    ),
  )
  const [windowError, setWindowError] = useState('')
  const [draftPushUrl, setDraftPushUrl] = useState(pushApiUrl)

  const INTERVAL_PRESETS = [
    { minutes: 15, label: '15m' },
    { minutes: 30, label: '30m' },
    { minutes: 60, label: '1h' },
    { minutes: 120, label: '2h' },
    { minutes: 180, label: '3h' },
    { minutes: 240, label: '4h' },
  ]

  const today = getTodayDateString()
  const todaySlots =
    affirmationSchedule.date === today ? affirmationSchedule.slots : []
  const deliveredSlotsCount = todaySlots.filter(
    (s) => s.status === 'delivered',
  ).length
  const pendingSlotsCount = todaySlots.filter(
    (s) => s.status === 'pending',
  ).length

  const handleWindowChange = (nextStart: string, nextEnd: string) => {
    setDraftStart(nextStart)
    setDraftEnd(nextEnd)
    if (!isValidAffirmationWindow(nextStart, nextEnd)) {
      setWindowError('End time must be later than start time.')
      return
    }
    setWindowError('')
    onUpdateAffirmationSettings({
      windowStart: nextStart,
      windowEnd: nextEnd,
    })
  }

  const handleIntervalInputChange = (rawValue: string) => {
    setDraftInterval(rawValue)
    const parsed = Number(rawValue)
    if (
      !Number.isFinite(parsed) ||
      parsed < MIN_AFFIRMATION_INTERVAL_MINUTES ||
      parsed > MAX_AFFIRMATION_INTERVAL_MINUTES
    ) {
      setWindowError(
        `Gap must be between ${MIN_AFFIRMATION_INTERVAL_MINUTES} and ${MAX_AFFIRMATION_INTERVAL_MINUTES} minutes.`,
      )
      return
    }
    setWindowError('')
    onUpdateAffirmationSettings({
      intervalMinutes: normalizeAffirmationInterval(parsed),
    })
  }

  const handleSelectIntervalPreset = (minutes: number) => {
    setDraftInterval(String(minutes))
    setWindowError('')
    onUpdateAffirmationSettings({ intervalMinutes: minutes })
  }

  const handleResetAffirmationWindow = () => {
    setDraftStart(DEFAULT_AFFIRMATION_SETTINGS.windowStart)
    setDraftEnd(DEFAULT_AFFIRMATION_SETTINGS.windowEnd)
    setDraftInterval(String(DEFAULT_AFFIRMATION_SETTINGS.intervalMinutes))
    setWindowError('')
    onUpdateAffirmationSettings({
      windowStart: DEFAULT_AFFIRMATION_SETTINGS.windowStart,
      windowEnd: DEFAULT_AFFIRMATION_SETTINGS.windowEnd,
      intervalMinutes: DEFAULT_AFFIRMATION_SETTINGS.intervalMinutes,
    })
  }

  const handleRestoreFileChange = async (
    event: ChangeEvent<HTMLInputElement>,
  ) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return

    setErrorMessage('')
    setStatusMessage('')
    setIsRestoring(true)

    try {
      const content = await file.text()
      onRestoreBackup(content)
      setStatusMessage(
        `Backup restored from "${file.name}". All modules have been updated.`,
      )
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'Failed to restore the selected backup file.',
      )
    } finally {
      setIsRestoring(false)
    }
  }

  const handleConfirmReset = () => {
    onResetAllData()
    setConfirmingReset(false)
    setErrorMessage('')
    setStatusMessage('All workspace data has been reset.')
  }

  return (
    <section aria-labelledby="settings-heading" className="settings-section">
      <div className="page-header settings-page-header">
        <h2 id="settings-heading" className="page-title">
          Settings
        </h2>
        <p className="page-description">
          Manage theme preferences, notifications, backups, and exports.
        </p>
      </div>

      {/* Appearance */}
      <div className="settings-card">
        <div className="settings-card-header">
          <h3 className="settings-card-title">Appearance</h3>
          <p className="settings-card-subtitle">
            Your theme preference is saved automatically across sessions.
          </p>
        </div>

        <div
          className="theme-options-grid"
          role="radiogroup"
          aria-label="Theme preference"
        >
          {THEME_OPTIONS.map((option) => {
            const isSelected = themePreference === option.id
            return (
              <button
                key={option.id}
                type="button"
                role="radio"
                aria-checked={isSelected}
                className={`theme-option-card ${isSelected ? 'is-selected' : ''}`}
                onClick={() => onChangeThemePreference(option.id)}
              >
                <div className="theme-option-top">
                  {option.id === 'dark' ? (
                    <MoonIcon size={16} />
                  ) : (
                    <SunIcon size={16} />
                  )}
                  <span className="theme-option-label">{option.label}</span>
                </div>
                <span className="theme-option-hint">{option.hint}</span>
              </button>
            )
          })}
        </div>
      </div>

      {/* Browser & Global Notifications */}
      <div className="settings-card">
        <div className="settings-row">
          <div>
            <h3 className="settings-card-title">Notifications</h3>
            <p className="settings-card-subtitle">
              {!notificationsEnabled
                ? 'Notifications are globally paused across reminders and focus sessions.'
                : notificationPermission === 'granted'
                  ? 'Enabled for due reminders and completed focus sessions while GoalSpace is open or running in a background tab.'
                  : notificationPermission === 'denied'
                    ? 'Browser permission is blocked in site settings; in-app alerts remain active.'
                    : notificationPermission === 'unsupported'
                      ? 'Desktop notifications are unsupported in this browser; in-app alerts remain active.'
                      : 'Allow browser notifications to receive alerts even when switching tabs.'}
            </p>
          </div>

          <div className="settings-confirm-group">
            {notificationsEnabled && notificationPermission === 'default' && (
              <button
                type="button"
                className="settings-btn settings-btn-primary"
                onClick={() => void onRequestNotificationPermission()}
              >
                Allow browser alerts
              </button>
            )}
            <button
              type="button"
              className={`settings-btn ${notificationsEnabled ? 'settings-btn-primary' : 'settings-btn-secondary'}`}
              onClick={onToggleNotificationsEnabled}
              aria-pressed={notificationsEnabled}
            >
              {notificationsEnabled ? 'Notifications: On' : 'Notifications: Off'}
            </button>
          </div>
        </div>
        <p className="settings-card-subtitle">
          Local and Focus timer alerts only fire while GoalSpace is open
          (online or offline). Enable Background Web Push below for closed-app
          reminder and affirmation alerts when this device is online.
        </p>
      </div>

      {/* Web Push (Desktop & Android PWA) */}
      <div className="settings-card">
        <div className="settings-row">
          <div>
            <h3 className="settings-card-title">
              Background Web Push (Desktop &amp; Android PWA)
            </h3>
            <p className="settings-card-subtitle">
              Delivers synced reminders and daily affirmations when the browser
              or installed Android PWA is closed, provided this device has
              internet connectivity. Focus timer alerts and offline changes do
              not fire when closed until you reopen GoalSpace online.
            </p>
          </div>

          <span
            className={`settings-pill ${pushSubscribed && pushConfigured ? 'is-ok' : ''}`}
          >
            {!pushSupported
              ? 'Unsupported'
              : !pushConfigured
                ? 'Backend Not Configured'
                : pushSubscribed
                  ? 'Subscribed'
                  : 'Not Subscribed'}
          </span>
        </div>

        <div className="settings-push-url-row">
          <div className="settings-field settings-field-grow">
            <label htmlFor="push-worker-url" className="settings-label">
              Push Worker URL{' '}
              {pushEnvConfigured ? '(configured via build environment)' : '(VITE_PUSH_API_URL)'}
            </label>
            <input
              id="push-worker-url"
              type="url"
              className="settings-input"
              placeholder="https://goalspace-push-worker.your-subdomain.workers.dev"
              value={pushEnvConfigured ? pushApiUrl : draftPushUrl}
              disabled={pushEnvConfigured}
              onChange={(e) => setDraftPushUrl(e.target.value)}
            />
          </div>

          {!pushEnvConfigured && (
            <button
              type="button"
              className="settings-btn settings-btn-secondary"
              onClick={() => onSavePushApiUrl(draftPushUrl)}
            >
              Save Worker URL
            </button>
          )}
        </div>

        <div className="settings-actions-row">
          {pushSubscribed ? (
            <>
              <button
                type="button"
                className="settings-btn settings-btn-primary"
                onClick={() => void onSendTestPush()}
                disabled={pushBusy || !pushConfigured}
              >
                {pushBusy ? 'Sending...' : 'Send test push'}
              </button>
              <button
                type="button"
                className="settings-btn settings-btn-secondary"
                onClick={() => void onDisableWebPush()}
                disabled={pushBusy}
              >
                Disable background push
              </button>
            </>
          ) : (
            <button
              type="button"
              className="settings-btn settings-btn-primary"
              onClick={() => void onEnableWebPush()}
              disabled={pushBusy || !pushSupported || !pushConfigured}
            >
              {pushBusy ? 'Enabling...' : 'Enable background push'}
            </button>
          )}
        </div>

        {pushSubscribed && pushQueuedCount !== null && (
          <p className="settings-card-subtitle">
            Synced upcoming queue on push worker: {pushQueuedCount}{' '}
            {pushQueuedCount === 1 ? 'notification' : 'notifications'}.
          </p>
        )}

        {!isOnline && (
          <p className="settings-card-subtitle" role="status">
            Offline mode: changes are saved locally on this device and will
            sync to the push worker automatically when you reconnect.
          </p>
        )}

        {pushStatusMessage && (
          <p className="settings-status" role="status">
            {pushStatusMessage}
          </p>
        )}
        {pushErrorMessage && (
          <p className="settings-error" role="alert">
            {pushErrorMessage}
          </p>
        )}

        <p className="settings-card-subtitle">
          Android PWA tip: open GoalSpace over HTTPS in Chrome, tap Menu →
          Install app, and enable Background Push while online. Closed-app
          pushes require internet access and can be delayed by Android
          battery-saver or OEM background restrictions.
        </p>
      </div>

      {/* Daily Affirmations Schedule & Window */}
      <div className="settings-card">
        <div className="settings-row">
          <div>
            <h3 className="settings-card-title">
              Affirmation Daily Cycle &amp; Notifications
            </h3>
            <p className="settings-card-subtitle">
              All active affirmations cycle continuously every{' '}
              {formatIntervalLabel(affirmationSettings.intervalMinutes)} between{' '}
              {formatTime(affirmationSettings.windowStart)} and{' '}
              {formatTime(affirmationSettings.windowEnd)} and continue each day
              automatically.
            </p>
          </div>

          <button
            type="button"
            className={`settings-btn ${!affirmationSettings.notificationsPaused ? 'settings-btn-primary' : 'settings-btn-secondary'}`}
            onClick={() =>
              onUpdateAffirmationSettings({
                notificationsPaused: !affirmationSettings.notificationsPaused,
              })
            }
            aria-pressed={!affirmationSettings.notificationsPaused}
          >
            {affirmationSettings.notificationsPaused
              ? 'Affirmations: Paused'
              : 'Affirmations: Active'}
          </button>
        </div>

        <div className="settings-window-grid">
          <div className="settings-field">
            <label htmlFor="affirmation-window-start" className="settings-label">
              Window start
            </label>
            <input
              id="affirmation-window-start"
              type="time"
              className="settings-input"
              value={draftStart}
              onChange={(e) => handleWindowChange(e.target.value, draftEnd)}
            />
          </div>

          <div className="settings-field">
            <label htmlFor="affirmation-window-end" className="settings-label">
              Window end
            </label>
            <input
              id="affirmation-window-end"
              type="time"
              className="settings-input"
              value={draftEnd}
              onChange={(e) => handleWindowChange(draftStart, e.target.value)}
            />
          </div>

          <div className="settings-field">
            <label htmlFor="affirmation-interval-min" className="settings-label">
              Gap (minutes)
            </label>
            <input
              id="affirmation-interval-min"
              type="number"
              min={MIN_AFFIRMATION_INTERVAL_MINUTES}
              max={MAX_AFFIRMATION_INTERVAL_MINUTES}
              step={5}
              className="settings-input settings-input-sm"
              value={draftInterval}
              onChange={(e) => handleIntervalInputChange(e.target.value)}
            />
          </div>

          <div className="settings-window-actions">
            <button
              type="button"
              className="settings-btn settings-btn-secondary"
              onClick={handleResetAffirmationWindow}
              disabled={
                draftStart === DEFAULT_AFFIRMATION_SETTINGS.windowStart &&
                draftEnd === DEFAULT_AFFIRMATION_SETTINGS.windowEnd &&
                normalizeAffirmationInterval(
                  affirmationSettings.intervalMinutes,
                ) === DEFAULT_AFFIRMATION_SETTINGS.intervalMinutes
              }
            >
              Default (8 AM – 10 PM · 1h)
            </button>
            <button
              type="button"
              className="settings-btn settings-btn-secondary"
              onClick={() => {
                onRegenerateAffirmationSchedule()
                setErrorMessage('')
                setStatusMessage('Affirmation cycle rebuilt for today.')
              }}
              disabled={pendingSlotsCount === 0}
            >
              <ResetIcon size={14} />
              <span>Rebuild schedule ({pendingSlotsCount})</span>
            </button>
          </div>
        </div>

        <div className="settings-preset-row" role="group" aria-label="Notification gap presets">
          <span className="settings-label">Quick gap:</span>
          {INTERVAL_PRESETS.map((preset) => {
            const active =
              normalizeAffirmationInterval(affirmationSettings.intervalMinutes) ===
              preset.minutes
            return (
              <button
                key={preset.minutes}
                type="button"
                className={`settings-preset-btn ${active ? 'is-active' : ''}`}
                onClick={() => handleSelectIntervalPreset(preset.minutes)}
              >
                {preset.label}
              </button>
            )
          })}
        </div>

        {windowError && (
          <p className="settings-error" role="alert">
            {windowError}
          </p>
        )}

        <p className="settings-card-subtitle">
          Today&apos;s schedule: {todaySlots.length} slots ·{' '}
          {deliveredSlotsCount} delivered · {pendingSlotsCount} upcoming.
          Date-specific affirmations only notify on their assigned date.
        </p>
      </div>

      {/* Backup, Restore & Export */}
      <div className="settings-card">
        <div className="settings-card-header">
          <h3 className="settings-card-title">Data Backup, Restore &amp; Export</h3>
          <p className="settings-card-subtitle">
            All data is stored locally in your browser ({dataSummary.tasks}{' '}
            tasks, {dataSummary.goals} goals, {dataSummary.habits} habits,{' '}
            {dataSummary.reminders} reminders, {dataSummary.focusSessions} focus
            sessions, {dataSummary.visionItems} vision items,{' '}
            {dataSummary.affirmations} affirmations,{' '}
            {dataSummary.growthEntries} growth milestones).
          </p>
        </div>

        <div className="settings-actions-row">
          <button
            type="button"
            className="settings-btn settings-btn-primary"
            onClick={() => {
              onExportJsonBackup()
              setErrorMessage('')
              setStatusMessage('Full JSON backup exported.')
            }}
          >
            <DownloadIcon />
            <span>Export JSON backup</span>
          </button>

          <button
            type="button"
            className="settings-btn settings-btn-secondary"
            onClick={() => {
              onExportTasksCsv()
              setErrorMessage('')
              setStatusMessage('Tasks exported as CSV.')
            }}
            disabled={dataSummary.tasks === 0}
          >
            <DownloadIcon />
            <span>Export tasks (CSV)</span>
          </button>

          <button
            type="button"
            className="settings-btn settings-btn-secondary"
            onClick={() => fileInputRef.current?.click()}
            disabled={isRestoring}
          >
            <UploadIcon />
            <span>{isRestoring ? 'Restoring...' : 'Restore from JSON'}</span>
          </button>

          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            className="settings-file-input"
            onChange={(e) => void handleRestoreFileChange(e)}
          />
        </div>

        {statusMessage && (
          <p className="settings-status" role="status">
            {statusMessage}
          </p>
        )}
        {errorMessage && (
          <p className="settings-error" role="alert">
            {errorMessage}
          </p>
        )}
      </div>

      {/* Reset Workspace */}
      <div className="settings-card settings-danger-card">
        <div className="settings-row">
          <div>
            <h3 className="settings-card-title">Reset Workspace Data</h3>
            <p className="settings-card-subtitle">
              Permanently remove all tasks, goals, habits, vision items, and
              history from this browser.
            </p>
          </div>

          {!confirmingReset ? (
            <button
              type="button"
              className="settings-btn settings-btn-danger"
              onClick={() => setConfirmingReset(true)}
            >
              Reset all data
            </button>
          ) : (
            <div className="settings-confirm-group">
              <button
                type="button"
                className="settings-btn settings-btn-secondary"
                onClick={() => setConfirmingReset(false)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="settings-btn settings-btn-danger-solid"
                onClick={handleConfirmReset}
              >
                Confirm reset
              </button>
            </div>
          )}
        </div>
      </div>
    </section>
  )
}
