import { useState } from 'react'
import type { Goal } from '../types/goal'
import type {
  Reminder,
  ReminderDraft,
  ReminderFilter,
  ReminderTargetType,
} from '../types/reminder'
import type { Task } from '../types/task'
import {
  formatReminderDateTime,
  getTodayDateString,
  isReminderPastDue,
  parseLocalDateTime,
} from '../utils/date'
import { isTaskCompleted } from '../utils/tasks'
import { BellIcon, CheckIcon, EditIcon, PlusIcon, TrashIcon } from './Icons'
import { ReminderForm } from './ReminderForm'
import './RemindersView.css'

export type NotificationPermissionState =
  | NotificationPermission
  | 'unsupported'

interface RemindersViewProps {
  reminders: Reminder[]
  tasks: Task[]
  goals: Goal[]
  notificationsEnabled: boolean
  notificationPermission: NotificationPermissionState
  pushSupported: boolean
  pushConfigured: boolean
  pushSubscribed: boolean
  pushBusy: boolean
  pushQueuedCount: number | null
  pushStatusMessage: string
  pushErrorMessage: string
  isOnline: boolean
  prefillTarget: { targetType: ReminderTargetType; targetId: string } | null
  onClearPrefill: () => void
  onToggleNotificationsEnabled: () => void
  onRequestPermission: () => Promise<void>
  onEnableWebPush: () => Promise<void>
  onDisableWebPush: () => Promise<void>
  onSendTestPush: () => Promise<void>
  onAddReminder: (draft: ReminderDraft) => void
  onUpdateReminder: (reminderId: string, draft: ReminderDraft) => void
  onToggleReminder: (reminderId: string) => void
  onToggleReminderCompleted: (reminderId: string) => void
  onDeleteReminder: (reminderId: string) => void
}

const FILTER_OPTIONS: { id: ReminderFilter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'upcoming', label: 'Upcoming' },
  { id: 'overdue', label: 'Overdue' },
  { id: 'completed', label: 'Completed' },
]

export function RemindersView({
  reminders,
  tasks,
  goals,
  notificationsEnabled,
  notificationPermission,
  pushSupported,
  pushConfigured,
  pushSubscribed,
  pushBusy,
  pushQueuedCount,
  pushStatusMessage,
  pushErrorMessage,
  isOnline,
  prefillTarget,
  onClearPrefill,
  onToggleNotificationsEnabled,
  onRequestPermission,
  onEnableWebPush,
  onDisableWebPush,
  onSendTestPush,
  onAddReminder,
  onUpdateReminder,
  onToggleReminder,
  onToggleReminderCompleted,
  onDeleteReminder,
}: RemindersViewProps) {
  const [filter, setFilter] = useState<ReminderFilter>('all')
  const [isAdding, setIsAdding] = useState(prefillTarget !== null)
  const [editingReminderId, setEditingReminderId] = useState<string | null>(
    null,
  )

  const taskById = new Map(tasks.map((t) => [t.id, t]))
  const goalById = new Map(goals.map((g) => [g.id, g]))
  const now = new Date()

  const getReminderMeta = (reminder: Reminder) => {
    const targetTask =
      reminder.targetType === 'task'
        ? taskById.get(reminder.targetId)
        : undefined
    const targetGoal =
      reminder.targetType === 'goal'
        ? goalById.get(reminder.targetId)
        : undefined

    const title =
      reminder.targetType === 'standalone'
        ? reminder.title || 'Untitled reminder'
        : targetTask?.title ?? targetGoal?.title ?? 'Removed item'

    const isCompleted =
      reminder.completed ||
      (targetTask ? isTaskCompleted(targetTask) : false) ||
      targetGoal?.status === 'completed'

    const pastDue = isReminderPastDue(reminder.date, reminder.time, now)
    const isOverdue = !isCompleted && reminder.enabled && pastDue
    const isExpiredDisabled = !isCompleted && !reminder.enabled && pastDue
    const isUpcoming = !isCompleted && !pastDue

    return {
      title,
      isCompleted,
      isOverdue,
      isExpiredDisabled,
      isUpcoming,
    }
  }

  const sortedReminders = [...reminders].sort((a, b) => {
    const timeA = parseLocalDateTime(a.date, a.time)?.getTime() ?? 0
    const timeB = parseLocalDateTime(b.date, b.time)?.getTime() ?? 0
    return timeA - timeB
  })

  const metaList = sortedReminders.map((reminder) => ({
    reminder,
    meta: getReminderMeta(reminder),
  }))

  const counts: Record<ReminderFilter, number> = {
    all: metaList.length,
    upcoming: metaList.filter((m) => m.meta.isUpcoming).length,
    overdue: metaList.filter((m) => m.meta.isOverdue).length,
    completed: metaList.filter(
      (m) => m.meta.isCompleted || m.meta.isExpiredDisabled,
    ).length,
  }

  const filteredReminders = metaList.filter(({ meta }) => {
    if (filter === 'upcoming') return meta.isUpcoming
    if (filter === 'overdue') return meta.isOverdue
    if (filter === 'completed')
      return meta.isCompleted || meta.isExpiredDisabled
    return true
  })

  const editingReminder =
    editingReminderId !== null
      ? reminders.find((r) => r.id === editingReminderId) ?? null
      : null

  const showCreateForm = isAdding || prefillTarget !== null

  const handleOpenAdd = () => {
    setEditingReminderId(null)
    setIsAdding(true)
  }

  const handleCloseForm = () => {
    setIsAdding(false)
    onClearPrefill()
  }

  const handleAddSubmit = (draft: ReminderDraft) => {
    onAddReminder(draft)
    setIsAdding(false)
    onClearPrefill()
  }

  const handleUpdateSubmit = (draft: ReminderDraft) => {
    if (!editingReminderId) return
    onUpdateReminder(editingReminderId, draft)
    setEditingReminderId(null)
  }

  const handleOpenEdit = (reminderId: string) => {
    setIsAdding(false)
    onClearPrefill()
    setEditingReminderId(reminderId)
  }

  const handleDelete = (reminderId: string) => {
    onDeleteReminder(reminderId)
    if (editingReminderId === reminderId) {
      setEditingReminderId(null)
    }
  }

  return (
    <section aria-labelledby="reminders-heading" className="reminders-section">
      <div className="reminders-header">
        <div className="page-header reminders-page-header">
          <h2 id="reminders-heading" className="page-title">
            Reminders
          </h2>
          <p className="page-description">
            Create standalone reminders or alerts linked to tasks and goals.
          </p>
        </div>

        {!showCreateForm && !editingReminder && (
          <button
            type="button"
            className="reminder-btn reminder-btn-primary"
            onClick={handleOpenAdd}
          >
            <PlusIcon />
            <span>Add reminder</span>
          </button>
        )}
      </div>

      {/* Global Notification Controls & Permission Card */}
      <div className="notification-settings-card">
        <div className="notification-banner-top">
          <div className="notification-banner-left">
            <BellIcon size={17} />
            <div>
              <div className="notification-banner-title">
                Notifications {notificationsEnabled ? 'enabled' : 'paused'}
              </div>
              <div className="notification-banner-sub">
                {!notificationsEnabled
                  ? 'All in-app and browser alerts are muted globally.'
                  : notificationPermission === 'granted'
                    ? 'Browser alerts fire via Service Worker while GoalSpace is open or in a background tab.'
                    : notificationPermission === 'denied'
                      ? 'Browser permission is blocked in site settings; in-app alerts remain active.'
                      : notificationPermission === 'unsupported'
                        ? 'Desktop notifications are unsupported in this browser; in-app alerts remain active.'
                        : 'Allow browser notifications to receive alerts even when switching tabs.'}
              </div>
            </div>
          </div>

          <div className="notification-banner-controls">
            {notificationsEnabled && notificationPermission === 'default' && (
              <button
                type="button"
                className="reminder-btn reminder-btn-secondary reminder-btn-sm"
                onClick={() => void onRequestPermission()}
              >
                Allow browser alerts
              </button>
            )}

            <button
              type="button"
              role="switch"
              aria-checked={notificationsEnabled}
              aria-label="Toggle all notifications"
              className={`reminder-switch ${notificationsEnabled ? 'is-on' : ''}`}
              onClick={onToggleNotificationsEnabled}
            >
              <span className="reminder-switch-thumb" />
            </button>
          </div>
        </div>

        <div className="notification-push-row">
          <div className="notification-push-meta">
            <span
              className={`notification-push-pill ${pushSubscribed && pushConfigured && notificationPermission === 'granted' ? 'is-ok' : ''}`}
            >
              {!pushSupported
                ? 'Web Push unsupported here'
                : !pushConfigured
                  ? 'Push backend not configured'
                  : notificationPermission === 'denied'
                    ? 'Permission blocked'
                    : pushSubscribed
                      ? `Background push active${pushQueuedCount !== null ? ` · ${pushQueuedCount} queued` : ''}`
                      : 'Background push inactive'}
            </span>
          </div>

          <div className="notification-push-actions">
            {pushSupported && pushConfigured && (
              <>
                {pushSubscribed ? (
                  <>
                    <button
                      type="button"
                      className="reminder-btn reminder-btn-secondary reminder-btn-sm"
                      onClick={() => void onSendTestPush()}
                      disabled={pushBusy}
                    >
                      Send test push
                    </button>
                    <button
                      type="button"
                      className="reminder-btn reminder-btn-secondary reminder-btn-sm"
                      onClick={() => void onDisableWebPush()}
                      disabled={pushBusy}
                    >
                      Disable background push
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    className="reminder-btn reminder-btn-primary reminder-btn-sm"
                    onClick={() => void onEnableWebPush()}
                    disabled={pushBusy}
                  >
                    {pushBusy ? 'Subscribing...' : 'Enable background push'}
                  </button>
                )}
              </>
            )}
          </div>
        </div>

        {pushStatusMessage && (
          <p className="notification-push-status" role="status">
            {pushStatusMessage}
          </p>
        )}
        {pushErrorMessage && (
          <p className="notification-push-error" role="alert">
            {pushErrorMessage}
          </p>
        )}

        {pushConfigured &&
          notificationPermission === 'denied' &&
          !pushErrorMessage && (
            <p className="notification-push-error" role="alert">
              Notifications are blocked in your browser site settings. Re-allow
              notifications for GoalSpace to enable Background Push.
            </p>
          )}

        <p className="notification-limitation-note">
          {!isOnline
            ? 'Offline mode: reminders still fire locally while GoalSpace is open, and offline edits will sync to Background Push once internet returns.'
            : !pushConfigured
              ? 'Background push service is unavailable in this environment—reminders currently fire only while GoalSpace is open.'
              : notificationPermission === 'denied'
                ? 'Browser notifications are blocked in site settings; in-app reminder banners while GoalSpace is open are still shown.'
                : pushSubscribed
                  ? 'Background Web Push is active. Synced reminders deliver when GoalSpace or the browser is closed only while your device has internet access.'
                  : 'Enable Background Push above to receive synced reminders when GoalSpace or the browser is closed (requires internet connectivity; Focus timer alerts only run while open).'}
        </p>
      </div>

      {showCreateForm && !editingReminder && (
        <ReminderForm
          key={
            prefillTarget
              ? `${prefillTarget.targetType}-${prefillTarget.targetId}`
              : 'new-reminder'
          }
          tasks={tasks}
          goals={goals}
          initialValues={
            prefillTarget
              ? {
                  targetType: prefillTarget.targetType,
                  targetId: prefillTarget.targetId,
                  date:
                    (prefillTarget.targetType === 'task'
                      ? taskById.get(prefillTarget.targetId)?.dueDate
                      : goalById.get(prefillTarget.targetId)?.targetDate) ||
                    getTodayDateString(),
                  time:
                    (prefillTarget.targetType === 'task'
                      ? taskById.get(prefillTarget.targetId)?.startTime
                      : undefined) || '09:00',
                  enabled: true,
                }
              : undefined
          }
          formTitle="New reminder"
          submitLabel="Set reminder"
          onSubmit={handleAddSubmit}
          onCancel={handleCloseForm}
        />
      )}

      {editingReminder && (
        <ReminderForm
          key={editingReminder.id}
          tasks={tasks}
          goals={goals}
          initialValues={{
            targetType: editingReminder.targetType,
            targetId: editingReminder.targetId,
            title: editingReminder.title,
            description: editingReminder.description,
            date: editingReminder.date,
            time: editingReminder.time,
            enabled: editingReminder.enabled,
          }}
          formTitle="Edit reminder"
          submitLabel="Save changes"
          onSubmit={handleUpdateSubmit}
          onCancel={() => setEditingReminderId(null)}
        />
      )}

      <div className="reminders-toolbar">
        <div
          className="reminder-filter-group"
          role="tablist"
          aria-label="Filter reminders"
        >
          {FILTER_OPTIONS.map((option) => {
            const isActive = filter === option.id
            return (
              <button
                key={option.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                className={`reminder-filter-tab ${isActive ? 'is-active' : ''}`}
                onClick={() => setFilter(option.id)}
              >
                <span>{option.label}</span>
                <span className="reminder-filter-count">
                  {counts[option.id]}
                </span>
              </button>
            )
          })}
        </div>
      </div>

      {filteredReminders.length === 0 ? (
        <div className="reminders-empty">
          <p className="reminders-empty-title">
            {reminders.length === 0
              ? 'No reminders scheduled'
              : `No ${filter} reminders`}
          </p>
          <p className="reminders-empty-hint">
            {reminders.length === 0
              ? 'Click "Add reminder" to set a standalone alert or link one to a task or goal.'
              : 'Switch filters or add a new reminder above.'}
          </p>
        </div>
      ) : (
        <ul className="reminder-list">
          {filteredReminders.map(({ reminder, meta }) => {
            const typeLabel =
              reminder.targetType === 'standalone'
                ? 'Standalone'
                : reminder.targetType === 'task'
                  ? 'Task'
                  : 'Goal'

            return (
              <li
                key={reminder.id}
                className={`reminder-card ${!reminder.enabled || meta.isCompleted ? 'is-disabled' : ''}`}
              >
                <button
                  type="button"
                  className={`reminder-done-btn ${meta.isCompleted ? 'is-checked' : ''}`}
                  onClick={() => onToggleReminderCompleted(reminder.id)}
                  aria-label={
                    meta.isCompleted
                      ? `Reopen reminder "${meta.title}"`
                      : `Mark reminder "${meta.title}" completed`
                  }
                  aria-pressed={meta.isCompleted}
                  title={
                    meta.isCompleted ? 'Reopen reminder' : 'Mark completed'
                  }
                >
                  {meta.isCompleted && <CheckIcon />}
                </button>

                <div className="reminder-body">
                  <div className="reminder-top-row">
                    <span
                      className={`reminder-title ${meta.isCompleted ? 'is-done' : ''}`}
                    >
                      {meta.title}
                    </span>
                    <div className="reminder-badges">
                      <span className="reminder-type-badge">{typeLabel}</span>

                      {meta.isCompleted ? (
                        <span className="reminder-state-badge is-done">
                          Completed
                        </span>
                      ) : meta.isExpiredDisabled ? (
                        <span className="reminder-state-badge is-disabled">
                          Expired
                        </span>
                      ) : !reminder.enabled ? (
                        <span className="reminder-state-badge is-disabled">
                          Paused
                        </span>
                      ) : meta.isOverdue ? (
                        <span className="reminder-state-badge is-past-due">
                          Overdue
                        </span>
                      ) : (
                        <span className="reminder-state-badge is-upcoming">
                          Upcoming
                        </span>
                      )}
                    </div>
                  </div>

                  <p className="reminder-datetime">
                    {formatReminderDateTime(reminder.date, reminder.time)}
                  </p>

                  {reminder.description && (
                    <p className="reminder-note">{reminder.description}</p>
                  )}
                </div>

                <div className="reminder-actions">
                  {!meta.isCompleted && (
                    <button
                      type="button"
                      role="switch"
                      aria-checked={reminder.enabled}
                      aria-label={
                        reminder.enabled
                          ? `Disable alert for "${meta.title}"`
                          : `Enable alert for "${meta.title}"`
                      }
                      title={
                        reminder.enabled ? 'Disable alert' : 'Enable alert'
                      }
                      className={`reminder-switch ${reminder.enabled ? 'is-on' : ''}`}
                      onClick={() => onToggleReminder(reminder.id)}
                    >
                      <span className="reminder-switch-thumb" />
                    </button>
                  )}
                  <button
                    type="button"
                    className="reminder-icon-btn"
                    onClick={() => handleOpenEdit(reminder.id)}
                    aria-label={`Edit reminder "${meta.title}"`}
                  >
                    <EditIcon />
                  </button>
                  <button
                    type="button"
                    className="reminder-icon-btn is-danger"
                    onClick={() => handleDelete(reminder.id)}
                    aria-label={`Delete reminder "${meta.title}"`}
                  >
                    <TrashIcon />
                  </button>
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
