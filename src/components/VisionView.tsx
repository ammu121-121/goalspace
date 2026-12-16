import { useState, type FormEvent } from 'react'
import type {
  Affirmation,
  AffirmationDraft,
  AffirmationScheduleMode,
  AffirmationSettings,
  DailyAffirmationSchedule,
  VisionItem,
  VisionItemDraft,
} from '../types/vision'
import {
  formatIntervalLabel,
  getAffirmationsForDate,
  isAffirmationDateOverride,
  normalizeAffirmationInterval,
} from '../utils/affirmation'
import {
  addDays,
  formatShortDate,
  formatTime,
  getTodayDateString,
  parseLocalDateTime,
} from '../utils/date'
import { getLocalDateKeyFromIso } from '../utils/tasks'
import {
  BellIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  EditIcon,
  PlusIcon,
  ResetIcon,
  SlidersIcon,
  SparkleIcon,
  TrashIcon,
} from './Icons'
import { VisionItemForm } from './VisionItemForm'
import './VisionView.css'

interface VisionViewProps {
  visionItems: VisionItem[]
  affirmations: Affirmation[]
  affirmationSettings: AffirmationSettings
  affirmationSchedule: DailyAffirmationSchedule
  storageError: string
  notificationsEnabled: boolean
  onAddVisionItem: (draft: VisionItemDraft) => void
  onUpdateVisionItem: (itemId: string, draft: VisionItemDraft) => void
  onDeleteVisionItem: (itemId: string) => void
  onAddAffirmation: (draft: AffirmationDraft) => void
  onUpdateAffirmation: (affirmationId: string, draft: AffirmationDraft) => void
  onToggleAffirmationPaused: (affirmationId: string) => void
  onDeleteAffirmation: (affirmationId: string) => void
  onToggleAffirmationNotificationsPaused: () => void
  onUpdateAffirmationInterval: (intervalMinutes: number) => void
  onPromotePastOverridesToDaily: () => void
  onRegenerateAffirmationSchedule: () => void
  onOpenSettings: () => void
}

export function VisionView({
  visionItems,
  affirmations,
  affirmationSettings,
  affirmationSchedule,
  storageError,
  notificationsEnabled,
  onAddVisionItem,
  onUpdateVisionItem,
  onDeleteVisionItem,
  onAddAffirmation,
  onUpdateAffirmation,
  onToggleAffirmationPaused,
  onDeleteAffirmation,
  onToggleAffirmationNotificationsPaused,
  onUpdateAffirmationInterval,
  onPromotePastOverridesToDaily,
  onRegenerateAffirmationSchedule,
  onOpenSettings,
}: VisionViewProps) {
  const today = getTodayDateString()

  const [isAddingVision, setIsAddingVision] = useState(false)
  const [editingVisionId, setEditingVisionId] = useState<string | null>(null)

  const [selectedDate, setSelectedDate] = useState(today)

  // New affirmation state
  const [newAffirmationText, setNewAffirmationText] = useState('')
  const [newScheduleMode, setNewScheduleMode] =
    useState<AffirmationScheduleMode>('daily')
  const [newAffirmationDate, setNewAffirmationDate] = useState(today)
  const [newNotifyEnabled, setNewNotifyEnabled] = useState(true)
  const [newNotifyTime, setNewNotifyTime] = useState('09:00')
  const [affirmationError, setAffirmationError] = useState('')

  // Edit affirmation state
  const [editingAffirmationId, setEditingAffirmationId] = useState<
    string | null
  >(null)
  const [editingText, setEditingText] = useState('')
  const [editingScheduleMode, setEditingScheduleMode] =
    useState<AffirmationScheduleMode>('daily')
  const [editingDate, setEditingDate] = useState(today)
  const [editingNotifyEnabled, setEditingNotifyEnabled] = useState(true)
  const [editingNotifyTime, setEditingNotifyTime] = useState('09:00')
  const [editingError, setEditingError] = useState('')

  const affirmationById = new Map(affirmations.map((a) => [a.id, a]))
  const todayScheduledEntries =
    affirmationSchedule.date === today
      ? affirmationSchedule.slots
          .map((slot) => {
            const affirmation = affirmationById.get(slot.affirmationId)
            return affirmation && !affirmation.paused
              ? { slot, affirmation }
              : null
          })
          .filter(
            (
              entry,
            ): entry is {
              slot: (typeof affirmationSchedule.slots)[number]
              affirmation: Affirmation
            } => entry !== null,
          )
      : []

  const scheduledForSelectedDate = getAffirmationsForDate(
    affirmations,
    selectedDate,
  )

  const pastOverrideCount = affirmations.filter(
    (a) => isAffirmationDateOverride(a) && a.scheduledDate < today,
  ).length
  const currentInterval = normalizeAffirmationInterval(
    affirmationSettings.intervalMinutes,
  )
  const QUICK_INTERVALS = [15, 30, 60, 120, 180]

  const sortedAffirmations = [...affirmations].sort((a, b) => {
    const aPaused = Boolean(a.paused)
    const bPaused = Boolean(b.paused)
    if (aPaused !== bPaused) return aPaused ? 1 : -1
    const aOverride = isAffirmationDateOverride(a)
    const bOverride = isAffirmationDateOverride(b)
    if (aOverride !== bOverride) return aOverride ? -1 : 1
    if (aOverride && a.scheduledDate !== b.scheduledDate) {
      return a.scheduledDate.localeCompare(b.scheduledDate)
    }
    return b.createdAt.localeCompare(a.createdAt)
  })

  const editingVisionItem =
    editingVisionId !== null
      ? visionItems.find((item) => item.id === editingVisionId) ?? null
      : null

  const handleCreateVision = (draft: VisionItemDraft) => {
    onAddVisionItem(draft)
    setIsAddingVision(false)
  }

  const handleSaveVisionEdit = (draft: VisionItemDraft) => {
    if (!editingVisionId) return
    onUpdateVisionItem(editingVisionId, draft)
    setEditingVisionId(null)
  }

  const handleDeleteVision = (itemId: string) => {
    onDeleteVisionItem(itemId)
    if (editingVisionId === itemId) {
      setEditingVisionId(null)
    }
  }

  const handleSelectedDateChange = (nextDate: string) => {
    setSelectedDate(nextDate)
    setNewAffirmationDate(nextDate)
  }

  const handleCreateAffirmation = (event: FormEvent) => {
    event.preventDefault()
    const trimmed = newAffirmationText.trim()
    if (!trimmed) {
      setAffirmationError('Please enter an affirmation.')
      return
    }
    const dateValue =
      newScheduleMode === 'specific-date' ? newAffirmationDate || selectedDate : today
    if (
      newScheduleMode === 'specific-date' &&
      newNotifyEnabled &&
      !parseLocalDateTime(dateValue, newNotifyTime)
    ) {
      setAffirmationError('Please select a valid notification date and time.')
      return
    }

    onAddAffirmation({
      text: trimmed,
      scheduleMode: newScheduleMode,
      scheduledDate: dateValue,
      paused: false,
      notifyEnabled:
        newScheduleMode === 'specific-date' ? newNotifyEnabled : false,
      notifyTime:
        newScheduleMode === 'specific-date' && newNotifyEnabled
          ? newNotifyTime
          : undefined,
    })

    setNewAffirmationText('')
    setNewScheduleMode('daily')
    setNewNotifyEnabled(true)
    setNewNotifyTime('09:00')
    setAffirmationError('')
  }

  const handleStartEditAffirmation = (affirmation: Affirmation) => {
    const mode: AffirmationScheduleMode = isAffirmationDateOverride(affirmation)
      ? 'specific-date'
      : 'daily'
    setEditingAffirmationId(affirmation.id)
    setEditingText(affirmation.text)
    setEditingScheduleMode(mode)
    setEditingDate(affirmation.scheduledDate || today)
    setEditingNotifyEnabled(affirmation.notifyEnabled)
    setEditingNotifyTime(affirmation.notifyTime || '09:00')
    setEditingError('')
  }

  const handleSaveAffirmationEdit = (
    event: FormEvent,
    affirmationId: string,
  ) => {
    event.preventDefault()
    const trimmed = editingText.trim()
    if (!trimmed) {
      setEditingError('Affirmation text cannot be empty.')
      return
    }
    if (
      editingScheduleMode === 'specific-date' &&
      editingNotifyEnabled &&
      !parseLocalDateTime(editingDate, editingNotifyTime)
    ) {
      setEditingError('Please select a valid notification date and time.')
      return
    }

    onUpdateAffirmation(affirmationId, {
      text: trimmed,
      scheduleMode: editingScheduleMode,
      scheduledDate: editingScheduleMode === 'specific-date' ? editingDate : today,
      notifyEnabled:
        editingScheduleMode === 'specific-date' ? editingNotifyEnabled : false,
      notifyTime:
        editingScheduleMode === 'specific-date' && editingNotifyEnabled
          ? editingNotifyTime
          : undefined,
    })
    setEditingAffirmationId(null)
    setEditingText('')
    setEditingError('')
  }

  const handleDeleteAffirmation = (affirmationId: string) => {
    onDeleteAffirmation(affirmationId)
    if (editingAffirmationId === affirmationId) {
      setEditingAffirmationId(null)
    }
  }

  return (
    <div className="vision-page">
      {storageError && (
        <div className="vision-storage-warning" role="alert">
          {storageError}
        </div>
      )}

      {/* Vision Board Section */}
      <section aria-labelledby="vision-heading" className="vision-section">
        <div className="vision-header">
          <div className="page-header vision-page-header">
            <h2 id="vision-heading" className="page-title">
              Vision Board
            </h2>
            <p className="page-description">
              Collect meaningful images and intentions that keep you inspired.
            </p>
          </div>

          {!isAddingVision && !editingVisionItem && (
            <button
              type="button"
              className="vision-btn vision-btn-primary"
              onClick={() => {
                setEditingVisionId(null)
                setIsAddingVision(true)
              }}
            >
              <PlusIcon />
              <span>Add item</span>
            </button>
          )}
        </div>

        {isAddingVision && (
          <VisionItemForm
            formTitle="New vision item"
            submitLabel="Add to board"
            onSubmit={handleCreateVision}
            onCancel={() => setIsAddingVision(false)}
          />
        )}

        {editingVisionItem && (
          <VisionItemForm
            key={editingVisionItem.id}
            formTitle="Edit vision item"
            submitLabel="Save changes"
            initialValues={{
              imageDataUrl: editingVisionItem.imageDataUrl,
              caption: editingVisionItem.caption,
              description: editingVisionItem.description,
            }}
            onSubmit={handleSaveVisionEdit}
            onCancel={() => setEditingVisionId(null)}
          />
        )}

        {visionItems.length === 0 ? (
          <div className="vision-empty">
            <p className="vision-empty-title">Your vision board is empty</p>
            <p className="vision-empty-hint">
              Upload an image with a caption and description to start building
              your board.
            </p>
          </div>
        ) : (
          <div className="vision-grid">
            {visionItems.map((item) => (
              <article key={item.id} className="vision-card">
                <div className="vision-card-media">
                  <img
                    src={item.imageDataUrl}
                    alt={item.caption}
                    className="vision-card-img"
                  />
                </div>

                <div className="vision-card-body">
                  <div className="vision-card-top">
                    <h3 className="vision-card-caption">{item.caption}</h3>
                    <div className="vision-card-actions">
                      <button
                        type="button"
                        className="vision-icon-btn"
                        onClick={() => {
                          setIsAddingVision(false)
                          setEditingVisionId(item.id)
                        }}
                        aria-label={`Edit "${item.caption}"`}
                      >
                        <EditIcon />
                      </button>
                      <button
                        type="button"
                        className="vision-icon-btn is-danger"
                        onClick={() => handleDeleteVision(item.id)}
                        aria-label={`Delete "${item.caption}"`}
                      >
                        <TrashIcon />
                      </button>
                    </div>
                  </div>

                  {item.description && (
                    <p className="vision-card-description">
                      {item.description}
                    </p>
                  )}
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {/* Scheduled Personal Affirmations Section */}
      <section
        aria-labelledby="affirmations-heading"
        className="affirmations-section"
      >
        <div className="affirmations-card">
          <div className="affirmations-top-bar">
            <div className="affirmations-header">
              <div className="affirmations-title-row">
                <SparkleIcon size={17} />
                <h2 id="affirmations-heading" className="affirmations-title">
                  Daily Affirmations &amp; Schedule
                </h2>
              </div>
              <p className="affirmations-subtitle">
                All active affirmations deliver one by one in a continuous
                cycle every {formatIntervalLabel(currentInterval)} (
                {formatTime(affirmationSettings.windowStart)} –{' '}
                {formatTime(affirmationSettings.windowEnd)}), restarting from
                the first after the last.
              </p>
            </div>

            <div className="affirmations-top-controls">
              <button
                type="button"
                className={`vision-btn vision-btn-sm ${affirmationSettings.notificationsPaused ? 'vision-btn-secondary' : 'vision-btn-primary'}`}
                onClick={onToggleAffirmationNotificationsPaused}
                aria-pressed={!affirmationSettings.notificationsPaused}
              >
                <BellIcon size={14} />
                <span>
                  {affirmationSettings.notificationsPaused
                    ? 'Notifications: Paused'
                    : 'Notifications: Active'}
                </span>
              </button>

              <select
                className="vision-btn vision-btn-secondary vision-btn-sm"
                value={
                  QUICK_INTERVALS.includes(currentInterval)
                    ? currentInterval
                    : 'custom'
                }
                onChange={(e) => {
                  const val = Number(e.target.value)
                  if (Number.isFinite(val) && val >= 5) {
                    onUpdateAffirmationInterval(val)
                  } else {
                    onOpenSettings()
                  }
                }}
                aria-label="Notification gap between affirmations"
                title="Gap between affirmation notifications"
              >
                <option value={15}>Every 15m</option>
                <option value={30}>Every 30m</option>
                <option value={60}>Every 1h</option>
                <option value={120}>Every 2h</option>
                <option value={180}>Every 3h</option>
                {!QUICK_INTERVALS.includes(currentInterval) && (
                  <option value="custom">
                    Every {formatIntervalLabel(currentInterval)}
                  </option>
                )}
              </select>

              <button
                type="button"
                className="vision-btn vision-btn-secondary vision-btn-sm"
                onClick={onRegenerateAffirmationSchedule}
                disabled={
                  todayScheduledEntries.filter((e) => e.slot.status === 'pending')
                    .length === 0
                }
                title="Rebuild remaining cycle slots for today"
              >
                <ResetIcon size={14} />
                <span>Rebuild</span>
              </button>

              <button
                type="button"
                className="vision-btn vision-btn-secondary vision-btn-sm"
                onClick={onOpenSettings}
              >
                <SlidersIcon size={14} />
                <span>Settings</span>
              </button>
            </div>
          </div>

          {pastOverrideCount > 0 && (
            <div className="affirmation-past-override-banner">
              <span>
                {pastOverrideCount}{' '}
                {pastOverrideCount === 1
                  ? 'affirmation is set to a past date override and will not repeat automatically.'
                  : 'affirmations are set to past date overrides and will not repeat automatically.'}
              </span>
              <button
                type="button"
                className="vision-btn vision-btn-secondary vision-btn-sm"
                onClick={onPromotePastOverridesToDaily}
              >
                Move to daily cycle
              </button>
            </div>
          )}

          {!notificationsEnabled && (
            <p className="affirmation-muted-notice">
              Global notifications are paused in Settings. Resume them there to
              receive browser or in-app alerts.
            </p>
          )}
          {notificationsEnabled && affirmationSettings.notificationsPaused && (
            <p className="affirmation-muted-notice">
              Affirmation notifications are currently paused. Resume above
              whenever you want sequential delivery alerts again.
            </p>
          )}

          {/* Today's Sequential Delivery Schedule */}
          <div className="affirmation-schedule-panel">
            <div className="affirmation-schedule-header">
              <span className="affirmation-spotlight-label">
                Today&apos;s delivery schedule ({todayScheduledEntries.length})
              </span>
              <span className="affirmation-schedule-window-pill">
                Every {formatIntervalLabel(currentInterval)} ·{' '}
                {formatTime(affirmationSettings.windowStart)} –{' '}
                {formatTime(affirmationSettings.windowEnd)}
              </span>
            </div>

            {todayScheduledEntries.length === 0 ? (
              <p className="affirmations-empty">
                No active affirmations scheduled for today. Add an affirmation
                below or resume a paused affirmation.
              </p>
            ) : (
              <ul className="affirmation-schedule-list">
                {todayScheduledEntries.map(({ slot, affirmation }) => {
                  const isOverrideMuted =
                    slot.source === 'date-override' && !affirmation.notifyEnabled
                  const deliveryLabel =
                    slot.status === 'delivered'
                      ? slot.deliveredAt
                        ? `Delivered · ${formatTime(
                            new Date(slot.deliveredAt)
                              .toTimeString()
                              .slice(0, 5),
                          )}`
                        : 'Delivered'
                      : slot.status === 'missed'
                        ? 'Missed (window passed)'
                        : affirmationSettings.notificationsPaused ||
                            !notificationsEnabled ||
                            isOverrideMuted
                          ? 'Notify paused'
                          : 'Upcoming'

                  return (
                    <li
                      key={`${slot.time}-${affirmation.id}-${slot.source}`}
                      className={`affirmation-schedule-item ${slot.status === 'delivered' ? 'is-delivered' : ''}`}
                    >
                      <span className="affirmation-schedule-time">
                        {formatTime(slot.time)}
                      </span>
                      <span className="affirmation-schedule-text">
                        &ldquo;{affirmation.text}&rdquo;
                      </span>
                      <div className="affirmation-schedule-badges">
                        <span className="affirmation-date-badge">
                          {slot.source === 'date-override'
                            ? 'Date override'
                            : 'Daily cycle'}
                        </span>
                        <span
                          className={`affirmation-delivery-badge is-${slot.status} ${
                            slot.status === 'pending' &&
                            (affirmationSettings.notificationsPaused ||
                              !notificationsEnabled ||
                              isOverrideMuted)
                              ? 'is-paused'
                              : ''
                          }`}
                        >
                          {deliveryLabel}
                        </span>
                      </div>
                    </li>
                  )
                })}
              </ul>
            )}
          </div>

          {/* Date Override Previewer */}
          <div className="affirmation-spotlight">
            <div className="affirmation-spotlight-meta">
              <span className="affirmation-spotlight-label">
                {selectedDate === today
                  ? 'Date override & calendar preview'
                  : `Preview for ${formatShortDate(selectedDate)} (${scheduledForSelectedDate.length})`}
              </span>
              <div className="affirmation-date-nav">
                <button
                  type="button"
                  className="vision-icon-btn"
                  onClick={() =>
                    handleSelectedDateChange(addDays(selectedDate, -1))
                  }
                  aria-label="Previous date"
                >
                  <ChevronLeftIcon />
                </button>
                <input
                  type="date"
                  className="affirmation-date-picker"
                  value={selectedDate}
                  onChange={(e) => {
                    if (e.target.value) handleSelectedDateChange(e.target.value)
                  }}
                  aria-label="Preview affirmations for date"
                />
                <button
                  type="button"
                  className="vision-icon-btn"
                  onClick={() =>
                    handleSelectedDateChange(addDays(selectedDate, 1))
                  }
                  aria-label="Next date"
                >
                  <ChevronRightIcon />
                </button>
                <button
                  type="button"
                  className="vision-btn vision-btn-secondary vision-btn-sm"
                  onClick={() => handleSelectedDateChange(today)}
                  disabled={selectedDate === today}
                >
                  Today
                </button>
              </div>
            </div>

            {selectedDate !== today &&
              (scheduledForSelectedDate.length === 0 ? (
                <p className="affirmations-empty">
                  No active affirmations for {formatShortDate(selectedDate)}.
                </p>
              ) : (
                <div className="affirmation-spotlight-list">
                  {scheduledForSelectedDate.map((item) => (
                    <p key={item.id} className="affirmation-spotlight-quote">
                      &ldquo;{item.text}&rdquo;{' '}
                      <span className="affirmation-inline-tag">
                        {isAffirmationDateOverride(item)
                          ? `Override${item.notifyTime ? ` · ${formatTime(item.notifyTime)}` : ''}`
                          : 'Daily rotation'}
                      </span>
                    </p>
                  ))}
                </div>
              ))}
          </div>

          {/* Create Affirmation Form */}
          <form
            className="affirmation-create-card"
            onSubmit={handleCreateAffirmation}
            noValidate
          >
            <div className="affirmation-create-grid">
              <div className="vision-field affirmation-field-full">
                <label htmlFor="new-affirmation-text" className="vision-label">
                  Affirmation
                </label>
                <input
                  id="new-affirmation-text"
                  type="text"
                  className="vision-input"
                  placeholder="Write a personal affirmation..."
                  value={newAffirmationText}
                  onChange={(e) => {
                    setNewAffirmationText(e.target.value)
                    if (affirmationError) setAffirmationError('')
                  }}
                />
              </div>

              <div className="vision-field affirmation-field-full">
                <span className="vision-label">Delivery schedule</span>
                <div className="affirmation-mode-toggle">
                  <button
                    type="button"
                    className={`affirmation-mode-btn ${newScheduleMode === 'daily' ? 'is-active' : ''}`}
                    onClick={() => setNewScheduleMode('daily')}
                  >
                    Daily cycle (every {formatIntervalLabel(currentInterval)})
                  </button>
                  <button
                    type="button"
                    className={`affirmation-mode-btn ${newScheduleMode === 'specific-date' ? 'is-active' : ''}`}
                    onClick={() => setNewScheduleMode('specific-date')}
                  >
                    Specific date override
                  </button>
                </div>
              </div>

              {newScheduleMode === 'specific-date' && (
                <>
                  <div className="vision-field">
                    <label
                      htmlFor="new-affirmation-date"
                      className="vision-label"
                    >
                      Override date
                    </label>
                    <input
                      id="new-affirmation-date"
                      type="date"
                      className="vision-input"
                      value={newAffirmationDate}
                      onChange={(e) => {
                        setNewAffirmationDate(e.target.value)
                        if (affirmationError) setAffirmationError('')
                      }}
                    />
                  </div>

                  <div className="vision-field">
                    <span className="vision-label">Override notification</span>
                    <div className="affirmation-notify-inputs">
                      <label className="affirmation-notify-check">
                        <input
                          type="checkbox"
                          checked={newNotifyEnabled}
                          onChange={(e) =>
                            setNewNotifyEnabled(e.target.checked)
                          }
                        />
                        <span>Fixed time</span>
                      </label>
                      {newNotifyEnabled && (
                        <input
                          type="time"
                          className="vision-input affirmation-time-input"
                          value={newNotifyTime}
                          onChange={(e) => {
                            setNewNotifyTime(e.target.value)
                            if (affirmationError) setAffirmationError('')
                          }}
                          aria-label="Affirmation notification time"
                        />
                      )}
                    </div>
                  </div>
                </>
              )}
            </div>

            {affirmationError && (
              <p className="vision-error">{affirmationError}</p>
            )}

            <div className="affirmation-create-actions">
              <button type="submit" className="vision-btn vision-btn-primary">
                <PlusIcon />
                <span>Add affirmation</span>
              </button>
            </div>
          </form>

          {/* All Affirmations List */}
          {sortedAffirmations.length === 0 ? (
            <p className="affirmations-empty">
              Your affirmations list is empty.
            </p>
          ) : (
            <ul className="affirmation-list">
              {sortedAffirmations.map((affirmation) => {
                const isEditing = editingAffirmationId === affirmation.id
                const isOverride = isAffirmationDateOverride(affirmation)
                const isPaused = Boolean(affirmation.paused)
                const deliveredDateKey =
                  affirmation.notifiedDate ||
                  getLocalDateKeyFromIso(affirmation.notifiedAt)
                const deliveredTodayCount = todayScheduledEntries.filter(
                  (entry) =>
                    entry.affirmation.id === affirmation.id &&
                    entry.slot.status === 'delivered',
                ).length
                const deliveredToday =
                  deliveredTodayCount > 0 || deliveredDateKey === today
                const deliveredTodayTime =
                  deliveredToday && affirmation.notifiedAt
                    ? getLocalDateKeyFromIso(affirmation.notifiedAt) === today
                      ? new Date(affirmation.notifiedAt)
                          .toTimeString()
                          .slice(0, 5)
                      : undefined
                    : undefined

                return (
                  <li
                    key={affirmation.id}
                    className={`affirmation-item ${isOverride && affirmation.scheduledDate === selectedDate ? 'is-selected-date' : ''} ${isPaused ? 'is-paused' : ''}`}
                  >
                    {isEditing ? (
                      <form
                        className="affirmation-edit-card"
                        onSubmit={(e) =>
                          handleSaveAffirmationEdit(e, affirmation.id)
                        }
                        noValidate
                      >
                        <div className="affirmation-create-grid">
                          <div className="vision-field affirmation-field-full">
                            <label className="vision-label">Affirmation</label>
                            <input
                              type="text"
                              className="vision-input"
                              value={editingText}
                              onChange={(e) => {
                                setEditingText(e.target.value)
                                if (editingError) setEditingError('')
                              }}
                              aria-label="Edit affirmation"
                              autoFocus
                            />
                          </div>

                          <div className="vision-field affirmation-field-full">
                            <span className="vision-label">
                              Delivery schedule
                            </span>
                            <div className="affirmation-mode-toggle">
                              <button
                                type="button"
                                className={`affirmation-mode-btn ${editingScheduleMode === 'daily' ? 'is-active' : ''}`}
                                onClick={() => setEditingScheduleMode('daily')}
                              >
                                Daily rotation
                              </button>
                              <button
                                type="button"
                                className={`affirmation-mode-btn ${editingScheduleMode === 'specific-date' ? 'is-active' : ''}`}
                                onClick={() =>
                                  setEditingScheduleMode('specific-date')
                                }
                              >
                                Specific date override
                              </button>
                            </div>
                          </div>

                          {editingScheduleMode === 'specific-date' && (
                            <>
                              <div className="vision-field">
                                <label className="vision-label">
                                  Override date
                                </label>
                                <input
                                  type="date"
                                  className="vision-input"
                                  value={editingDate}
                                  onChange={(e) => {
                                    setEditingDate(e.target.value)
                                    if (editingError) setEditingError('')
                                  }}
                                  aria-label="Edit scheduled date"
                                />
                              </div>

                              <div className="vision-field">
                                <span className="vision-label">
                                  Notification
                                </span>
                                <div className="affirmation-notify-inputs">
                                  <label className="affirmation-notify-check">
                                    <input
                                      type="checkbox"
                                      checked={editingNotifyEnabled}
                                      onChange={(e) =>
                                        setEditingNotifyEnabled(
                                          e.target.checked,
                                        )
                                      }
                                    />
                                    <span>Fixed time</span>
                                  </label>
                                  {editingNotifyEnabled && (
                                    <input
                                      type="time"
                                      className="vision-input affirmation-time-input"
                                      value={editingNotifyTime}
                                      onChange={(e) => {
                                        setEditingNotifyTime(e.target.value)
                                        if (editingError) setEditingError('')
                                      }}
                                      aria-label="Edit notification time"
                                    />
                                  )}
                                </div>
                              </div>
                            </>
                          )}
                        </div>

                        {editingError && (
                          <p className="vision-error">{editingError}</p>
                        )}

                        <div className="affirmation-edit-actions">
                          <button
                            type="button"
                            className="vision-btn vision-btn-secondary vision-btn-sm"
                            onClick={() => setEditingAffirmationId(null)}
                          >
                            Cancel
                          </button>
                          <button
                            type="submit"
                            className="vision-btn vision-btn-primary vision-btn-sm"
                          >
                            Save
                          </button>
                        </div>
                      </form>
                    ) : (
                      <>
                        <div className="affirmation-content">
                          <p className="affirmation-text">
                            &ldquo;{affirmation.text}&rdquo;
                          </p>
                          <div className="affirmation-badges">
                            {isOverride ? (
                              <span className="affirmation-today-badge">
                                Date override ·{' '}
                                {formatShortDate(affirmation.scheduledDate)}
                              </span>
                            ) : (
                              <span className="affirmation-date-badge">
                                Daily rotation
                              </span>
                            )}
                            {isOverride &&
                              affirmation.notifyEnabled &&
                              affirmation.notifyTime && (
                                <span className="affirmation-notify-badge">
                                  <BellIcon size={11} />
                                  <span>
                                    {formatTime(affirmation.notifyTime)}
                                  </span>
                                </span>
                              )}
                            {isPaused && (
                              <span className="affirmation-date-badge">
                                Paused
                              </span>
                            )}
                            {deliveredToday && (
                              <span className="affirmation-delivery-badge is-delivered">
                                Delivered today
                                {deliveredTodayTime
                                  ? ` (${formatTime(deliveredTodayTime)})`
                                  : ''}
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="affirmation-actions">
                          <button
                            type="button"
                            role="switch"
                            aria-checked={!isPaused}
                            aria-label={
                              isPaused
                                ? 'Resume affirmation in daily schedule'
                                : 'Pause affirmation'
                            }
                            title={isPaused ? 'Paused — click to resume' : 'Active — click to pause'}
                            className={`affirmation-switch ${!isPaused ? 'is-on' : ''}`}
                            onClick={() =>
                              onToggleAffirmationPaused(affirmation.id)
                            }
                          >
                            <span className="affirmation-switch-thumb" />
                          </button>
                          <button
                            type="button"
                            className="vision-icon-btn"
                            onClick={() =>
                              handleStartEditAffirmation(affirmation)
                            }
                            aria-label="Edit affirmation"
                          >
                            <EditIcon />
                          </button>
                          <button
                            type="button"
                            className="vision-icon-btn is-danger"
                            onClick={() =>
                              handleDeleteAffirmation(affirmation.id)
                            }
                            aria-label="Delete affirmation"
                          >
                            <TrashIcon />
                          </button>
                        </div>
                      </>
                    )}
                  </li>
                )
              })}
            </ul>
          )}
        </div>
      </section>
    </div>
  )
}
