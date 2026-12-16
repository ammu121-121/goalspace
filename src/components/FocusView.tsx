import { useState, type FormEvent } from 'react'
import type {
  FocusMode,
  FocusSession,
  FocusSettings,
  FocusTargetType,
  FocusTimerState,
} from '../types/focus'
import type { Goal } from '../types/goal'
import type { Task } from '../types/task'
import {
  formatCountdown,
  formatDuration,
  formatSessionTimestamp,
  getTodayDateString,
} from '../utils/date'
import { DEFAULT_FOCUS_SETTINGS } from '../utils/storage'
import { isTaskCompleted } from '../utils/tasks'
import {
  PauseIcon,
  PlayIcon,
  ResetIcon,
  SlidersIcon,
} from './Icons'
import './FocusView.css'

interface FocusViewProps {
  timer: FocusTimerState
  settings: FocusSettings
  history: FocusSession[]
  tasks: Task[]
  goals: Goal[]
  remainingSeconds: number
  onStartOrResume: () => void
  onPause: () => void
  onReset: () => void
  onSelectMode: (mode: FocusMode) => void
  onUpdateTarget: (targetType: FocusTargetType, targetId: string) => void
  onUpdateSettings: (nextSettings: FocusSettings) => void
  onClearHistory: () => void
}

const MODE_OPTIONS: { id: FocusMode; label: string }[] = [
  { id: 'focus', label: 'Focus' },
  { id: 'short-break', label: 'Short Break' },
  { id: 'long-break', label: 'Long Break' },
]

function isTodayIso(isoString: string, todayStr: string): boolean {
  const date = new Date(isoString)
  if (Number.isNaN(date.getTime())) return false
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}` === todayStr
}

export function FocusView({
  timer,
  settings,
  history,
  tasks,
  goals,
  remainingSeconds,
  onStartOrResume,
  onPause,
  onReset,
  onSelectMode,
  onUpdateTarget,
  onUpdateSettings,
  onClearHistory,
}: FocusViewProps) {
  const [showSettings, setShowSettings] = useState(false)
  const [focusInput, setFocusInput] = useState(String(settings.focusMinutes))
  const [shortBreakInput, setShortBreakInput] = useState(
    String(settings.shortBreakMinutes),
  )
  const [longBreakInput, setLongBreakInput] = useState(
    String(settings.longBreakMinutes),
  )
  const [intervalInput, setIntervalInput] = useState(
    String(settings.longBreakInterval),
  )

  const todayStr = getTodayDateString()
  const taskById = new Map(tasks.map((t) => [t.id, t]))
  const goalById = new Map(goals.map((g) => [g.id, g]))

  const sortedTasks = [...tasks].sort((a, b) => {
    const doneA = isTaskCompleted(a, todayStr)
    const doneB = isTaskCompleted(b, todayStr)
    return doneA === doneB ? 0 : doneA ? 1 : -1
  })
  const sortedGoals = [...goals].sort((a, b) =>
    a.status === b.status ? 0 : a.status === 'active' ? -1 : 1,
  )

  const totalFocusMinutes = history.reduce(
    (sum, s) => sum + s.durationMinutes,
    0,
  )
  const todaySessions = history.filter((s) =>
    isTodayIso(s.completedAt, todayStr),
  )
  const todayFocusMinutes = todaySessions.reduce(
    (sum, s) => sum + s.durationMinutes,
    0,
  )

  const progressPercent =
    timer.durationSeconds > 0
      ? Math.min(
          100,
          Math.max(
            0,
            Math.round(
              ((timer.durationSeconds - remainingSeconds) /
                timer.durationSeconds) *
                100,
            ),
          ),
        )
      : 0

  const currentCycleIndex =
    timer.completedFocusInCycle % settings.longBreakInterval

  const linkedItemTitle =
    timer.targetType === 'task'
      ? taskById.get(timer.targetId)?.title
      : timer.targetType === 'goal'
        ? goalById.get(timer.targetId)?.title
        : undefined

  const handleOpenSettings = () => {
    setFocusInput(String(settings.focusMinutes))
    setShortBreakInput(String(settings.shortBreakMinutes))
    setLongBreakInput(String(settings.longBreakMinutes))
    setIntervalInput(String(settings.longBreakInterval))
    setShowSettings((prev) => !prev)
  }

  const handleSaveSettings = (event: FormEvent) => {
    event.preventDefault()
    const clamp = (val: string, min: number, max: number, fallback: number) => {
      const parsed = Number(val)
      if (!Number.isFinite(parsed)) return fallback
      return Math.min(max, Math.max(min, Math.round(parsed)))
    }

    onUpdateSettings({
      focusMinutes: clamp(focusInput, 1, 180, settings.focusMinutes),
      shortBreakMinutes: clamp(
        shortBreakInput,
        1,
        60,
        settings.shortBreakMinutes,
      ),
      longBreakMinutes: clamp(
        longBreakInput,
        1,
        90,
        settings.longBreakMinutes,
      ),
      longBreakInterval: clamp(
        intervalInput,
        2,
        12,
        settings.longBreakInterval,
      ),
    })
    setShowSettings(false)
  }

  const handleResetDefaults = () => {
    setFocusInput(String(DEFAULT_FOCUS_SETTINGS.focusMinutes))
    setShortBreakInput(String(DEFAULT_FOCUS_SETTINGS.shortBreakMinutes))
    setLongBreakInput(String(DEFAULT_FOCUS_SETTINGS.longBreakMinutes))
    setIntervalInput(String(DEFAULT_FOCUS_SETTINGS.longBreakInterval))
    onUpdateSettings(DEFAULT_FOCUS_SETTINGS)
    setShowSettings(false)
  }

  const handleTargetTypeChange = (nextType: FocusTargetType) => {
    if (nextType === 'none') {
      onUpdateTarget('none', '')
      return
    }
    const defaultId =
      nextType === 'task'
        ? sortedTasks[0]?.id ?? ''
        : sortedGoals[0]?.id ?? ''
    onUpdateTarget(nextType, defaultId)
  }

  return (
    <section aria-labelledby="focus-heading" className="focus-section">
      <div className="focus-header">
        <div className="page-header focus-page-header">
          <h2 id="focus-heading" className="page-title">
            Focus
          </h2>
          <p className="page-description">
            Stay locked in with timed focus sessions and structured breaks.
          </p>
        </div>

        <button
          type="button"
          className={`focus-btn focus-btn-secondary ${showSettings ? 'is-active' : ''}`}
          onClick={handleOpenSettings}
          aria-expanded={showSettings}
        >
          <SlidersIcon />
          <span>Timer settings</span>
        </button>
      </div>

      {/* Customizable Settings Card */}
      {showSettings && (
        <form className="focus-settings-card" onSubmit={handleSaveSettings}>
          <div className="focus-settings-header">
            <h3 className="focus-settings-title">Timer settings</h3>
            <button
              type="button"
              className="focus-text-btn"
              onClick={handleResetDefaults}
            >
              Reset defaults
            </button>
          </div>

          <div className="focus-settings-grid">
            <div className="focus-field">
              <label htmlFor="focus-duration" className="focus-label">
                Focus (min)
              </label>
              <input
                id="focus-duration"
                type="number"
                min={1}
                max={180}
                className="focus-input"
                value={focusInput}
                onChange={(e) => setFocusInput(e.target.value)}
              />
            </div>

            <div className="focus-field">
              <label htmlFor="short-break-duration" className="focus-label">
                Short break (min)
              </label>
              <input
                id="short-break-duration"
                type="number"
                min={1}
                max={60}
                className="focus-input"
                value={shortBreakInput}
                onChange={(e) => setShortBreakInput(e.target.value)}
              />
            </div>

            <div className="focus-field">
              <label htmlFor="long-break-duration" className="focus-label">
                Long break (min)
              </label>
              <input
                id="long-break-duration"
                type="number"
                min={1}
                max={90}
                className="focus-input"
                value={longBreakInput}
                onChange={(e) => setLongBreakInput(e.target.value)}
              />
            </div>

            <div className="focus-field">
              <label htmlFor="long-break-interval" className="focus-label">
                Long break every
              </label>
              <input
                id="long-break-interval"
                type="number"
                min={2}
                max={12}
                className="focus-input"
                value={intervalInput}
                onChange={(e) => setIntervalInput(e.target.value)}
              />
            </div>
          </div>

          <div className="focus-settings-actions">
            <button
              type="button"
              className="focus-btn focus-btn-secondary"
              onClick={() => setShowSettings(false)}
            >
              Cancel
            </button>
            <button type="submit" className="focus-btn focus-btn-primary">
              Save settings
            </button>
          </div>
        </form>
      )}

      {/* Main Timer Card */}
      <div className="focus-timer-card">
        <div className="focus-timer-top">
          <div className="focus-mode-tabs" role="tablist" aria-label="Timer mode">
            {MODE_OPTIONS.map((option) => {
              const isActive = timer.mode === option.id
              return (
                <button
                  key={option.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  className={`focus-mode-tab ${isActive ? 'is-active' : ''}`}
                  onClick={() => onSelectMode(option.id)}
                >
                  {option.label}
                </button>
              )
            })}
          </div>

          <div
            className="focus-cycle-dots"
            title={`${currentCycleIndex} of ${settings.longBreakInterval} sessions before long break`}
            aria-label={`Cycle progress: ${currentCycleIndex} of ${settings.longBreakInterval} focus sessions`}
          >
            {Array.from({ length: settings.longBreakInterval }).map(
              (_, index) => (
                <span
                  key={index}
                  className={`cycle-dot ${index < currentCycleIndex ? 'is-filled' : ''}`}
                />
              ),
            )}
          </div>
        </div>

        <div className="focus-clock-block">
          <div className="focus-countdown" aria-live="off">
            {formatCountdown(remainingSeconds)}
          </div>
          {linkedItemTitle && (
            <span className="focus-active-link">
              Focusing on: <strong>{linkedItemTitle}</strong>
            </span>
          )}
        </div>

        <div
          className="focus-progress-track"
          role="progressbar"
          aria-valuenow={progressPercent}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label="Session progress"
        >
          <div
            className={`focus-progress-fill mode-${timer.mode}`}
            style={{ width: `${progressPercent}%` }}
          />
        </div>

        <div className="focus-controls">
          {timer.status === 'running' ? (
            <button
              type="button"
              className="focus-btn focus-btn-primary focus-btn-lg"
              onClick={onPause}
            >
              <PauseIcon />
              <span>Pause</span>
            </button>
          ) : (
            <button
              type="button"
              className="focus-btn focus-btn-primary focus-btn-lg"
              onClick={onStartOrResume}
            >
              <PlayIcon />
              <span>{timer.status === 'paused' ? 'Resume' : 'Start'}</span>
            </button>
          )}

          <button
            type="button"
            className="focus-btn focus-btn-secondary focus-btn-lg"
            onClick={onReset}
            disabled={
              timer.status === 'idle' &&
              remainingSeconds === timer.durationSeconds
            }
          >
            <ResetIcon />
            <span>Reset</span>
          </button>
        </div>

        <div className="focus-link-row">
          <label htmlFor="focus-target-type" className="focus-link-label">
            Link session
          </label>
          <select
            id="focus-target-type"
            className="focus-input focus-link-type"
            value={timer.targetType}
            onChange={(e) =>
              handleTargetTypeChange(e.target.value as FocusTargetType)
            }
          >
            <option value="none">No link</option>
            <option value="task" disabled={sortedTasks.length === 0}>
              Task
            </option>
            <option value="goal" disabled={sortedGoals.length === 0}>
              Goal
            </option>
          </select>

          {timer.targetType !== 'none' && (
            <select
              className="focus-input focus-link-item"
              aria-label={`Select ${timer.targetType} to link`}
              value={timer.targetId}
              onChange={(e) =>
                onUpdateTarget(timer.targetType, e.target.value)
              }
            >
              {timer.targetType === 'task'
                ? sortedTasks.map((task) => (
                    <option key={task.id} value={task.id}>
                      {task.title}
                      {isTaskCompleted(task, todayStr) ? ' (Done)' : ''}
                    </option>
                  ))
                : sortedGoals.map((goal) => (
                    <option key={goal.id} value={goal.id}>
                      {goal.title}
                    </option>
                  ))}
            </select>
          )}
        </div>
      </div>

      {/* Stats Summary */}
      <div className="focus-stats-grid">
        <div className="focus-stat-card">
          <span className="focus-stat-label">Completed sessions</span>
          <span className="focus-stat-value">{history.length}</span>
        </div>

        <div className="focus-stat-card">
          <span className="focus-stat-label">Total focus time</span>
          <span className="focus-stat-value">
            {totalFocusMinutes > 0 ? formatDuration(totalFocusMinutes) : '0m'}
          </span>
        </div>

        <div className="focus-stat-card">
          <span className="focus-stat-label">Today&apos;s focus</span>
          <span className="focus-stat-value">
            {todayFocusMinutes > 0 ? formatDuration(todayFocusMinutes) : '0m'}
            <span className="focus-stat-sub">
              {' '}
              · {todaySessions.length}{' '}
              {todaySessions.length === 1 ? 'session' : 'sessions'}
            </span>
          </span>
        </div>
      </div>

      {/* Session History */}
      <div className="focus-history-card">
        <div className="focus-history-header">
          <h3 className="focus-history-title">Session history</h3>
          {history.length > 0 && (
            <button
              type="button"
              className="focus-text-btn"
              onClick={onClearHistory}
            >
              Clear history
            </button>
          )}
        </div>

        {history.length === 0 ? (
          <p className="focus-history-empty">
            Completed focus sessions will appear here.
          </p>
        ) : (
          <ul className="focus-history-list">
            {history.map((session) => {
              const liveTitle =
                session.targetType === 'task' && session.targetId
                  ? taskById.get(session.targetId)?.title ?? session.targetTitle
                  : session.targetType === 'goal' && session.targetId
                    ? goalById.get(session.targetId)?.title ??
                      session.targetTitle
                    : undefined

              return (
                <li key={session.id} className="focus-history-item">
                  <div className="focus-history-main">
                    <span className="focus-history-name">
                      {liveTitle ?? 'Unlinked focus session'}
                    </span>
                    <div className="focus-history-badges">
                      {session.targetType !== 'none' && (
                        <span className="focus-history-tag">
                          {session.targetType === 'task' ? 'Task' : 'Goal'}
                        </span>
                      )}
                      <span className="focus-history-duration">
                        {formatDuration(session.durationMinutes)}
                      </span>
                    </div>
                  </div>
                  <span className="focus-history-time">
                    {formatSessionTimestamp(session.completedAt)}
                  </span>
                </li>
              )
            })}
          </ul>
        )}
      </div>
    </section>
  )
}
