import { useState, type FormEvent } from 'react'
import type { Goal } from '../types/goal'
import type { ReminderDraft, ReminderTargetType } from '../types/reminder'
import type { Task } from '../types/task'
import { getTodayDateString, parseLocalDateTime } from '../utils/date'

interface ReminderFormProps {
  tasks: Task[]
  goals: Goal[]
  initialValues?: ReminderDraft
  formTitle: string
  submitLabel: string
  onSubmit: (draft: ReminderDraft) => void
  onCancel: () => void
}

function getSuggestedDateTime(
  targetType: ReminderTargetType,
  targetId: string,
  tasks: Task[],
  goals: Goal[],
): { date: string; time: string } {
  const today = getTodayDateString()
  if (targetType === 'task') {
    const task = tasks.find((t) => t.id === targetId)
    return {
      date: task?.dueDate || today,
      time: task?.startTime || '09:00',
    }
  }
  if (targetType === 'goal') {
    const goal = goals.find((g) => g.id === targetId)
    return {
      date: goal?.targetDate || today,
      time: '09:00',
    }
  }
  return {
    date: today,
    time: '09:00',
  }
}

export function ReminderForm({
  tasks,
  goals,
  initialValues,
  formTitle,
  submitLabel,
  onSubmit,
  onCancel,
}: ReminderFormProps) {
  const defaultTargetType: ReminderTargetType =
    initialValues?.targetType ?? 'standalone'

  const defaultTargetId =
    initialValues?.targetId ??
    (defaultTargetType === 'task'
      ? tasks[0]?.id ?? ''
      : defaultTargetType === 'goal'
        ? goals[0]?.id ?? ''
        : '')

  const suggested = getSuggestedDateTime(
    defaultTargetType,
    defaultTargetId,
    tasks,
    goals,
  )

  const [targetType, setTargetType] =
    useState<ReminderTargetType>(defaultTargetType)
  const [targetId, setTargetId] = useState(defaultTargetId)
  const [title, setTitle] = useState(initialValues?.title ?? '')
  const [description, setDescription] = useState(
    initialValues?.description ?? '',
  )
  const [date, setDate] = useState(initialValues?.date ?? suggested.date)
  const [time, setTime] = useState(initialValues?.time ?? suggested.time)
  const [enabled, setEnabled] = useState(initialValues?.enabled ?? true)
  const [error, setError] = useState('')

  const availableTargets =
    targetType === 'task'
      ? tasks.map((t) => ({ id: t.id, label: t.title }))
      : targetType === 'goal'
        ? goals.map((g) => ({ id: g.id, label: g.title }))
        : []

  const handleTargetTypeChange = (nextType: ReminderTargetType) => {
    setTargetType(nextType)
    const nextFirstId =
      nextType === 'task'
        ? tasks[0]?.id ?? ''
        : nextType === 'goal'
          ? goals[0]?.id ?? ''
          : ''
    setTargetId(nextFirstId)

    if (!initialValues) {
      const nextSuggested = getSuggestedDateTime(
        nextType,
        nextFirstId,
        tasks,
        goals,
      )
      setDate(nextSuggested.date)
      setTime(nextSuggested.time)
    }
    if (error) setError('')
  }

  const handleTargetIdChange = (nextId: string) => {
    setTargetId(nextId)
    if (!initialValues && nextId) {
      const nextSuggested = getSuggestedDateTime(
        targetType,
        nextId,
        tasks,
        goals,
      )
      setDate(nextSuggested.date)
      setTime(nextSuggested.time)
    }
    if (error) setError('')
  }

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault()

    if (targetType === 'standalone') {
      if (!title.trim()) {
        setError('Please enter a reminder title.')
        return
      }
    } else if (!targetId) {
      setError(`Please select a ${targetType} first.`)
      return
    }

    if (!parseLocalDateTime(date, time)) {
      setError('Please choose a valid reminder date and time.')
      return
    }

    onSubmit({
      targetType,
      targetId: targetType === 'standalone' ? '' : targetId,
      title: targetType === 'standalone' ? title.trim() : undefined,
      description: description.trim() || undefined,
      date,
      time,
      enabled,
    })
  }

  return (
    <form className="reminder-form-card" onSubmit={handleSubmit} noValidate>
      <div className="reminder-form-header">
        <h3 className="reminder-form-title">{formTitle}</h3>
      </div>

      <div className="reminder-form-fields">
        <div className="reminder-field">
          <span className="reminder-label">Reminder type</span>
          <div className="reminder-type-toggle">
            <button
              type="button"
              className={`reminder-type-btn ${targetType === 'standalone' ? 'is-active' : ''}`}
              onClick={() => handleTargetTypeChange('standalone')}
            >
              Standalone
            </button>
            <button
              type="button"
              className={`reminder-type-btn ${targetType === 'task' ? 'is-active' : ''}`}
              onClick={() => handleTargetTypeChange('task')}
            >
              Task
            </button>
            <button
              type="button"
              className={`reminder-type-btn ${targetType === 'goal' ? 'is-active' : ''}`}
              onClick={() => handleTargetTypeChange('goal')}
            >
              Goal
            </button>
          </div>
        </div>

        {targetType === 'standalone' ? (
          <div className="reminder-field">
            <label htmlFor="reminder-title" className="reminder-label">
              Title
            </label>
            <input
              id="reminder-title"
              type="text"
              className="reminder-input"
              placeholder="e.g., Take vitamins, Submit weekly update"
              value={title}
              onChange={(e) => {
                setTitle(e.target.value)
                if (error) setError('')
              }}
              autoFocus
              required
            />
          </div>
        ) : (
          <div className="reminder-field">
            <label htmlFor="reminder-target" className="reminder-label">
              {targetType === 'task' ? 'Select task' : 'Select goal'}
            </label>
            <select
              id="reminder-target"
              className="reminder-input"
              value={targetId}
              onChange={(e) => handleTargetIdChange(e.target.value)}
              disabled={availableTargets.length === 0}
            >
              {availableTargets.length === 0 ? (
                <option value="">
                  No {targetType === 'task' ? 'tasks' : 'goals'} available
                </option>
              ) : (
                availableTargets.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.label}
                  </option>
                ))
              )}
            </select>
          </div>
        )}

        <div className="reminder-field">
          <label htmlFor="reminder-description" className="reminder-label">
            Description (optional)
          </label>
          <textarea
            id="reminder-description"
            className="reminder-input reminder-textarea"
            rows={2}
            placeholder="Add context or details for this reminder"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
        </div>

        <div className="reminder-form-row">
          <div className="reminder-field">
            <label htmlFor="reminder-date" className="reminder-label">
              Date
            </label>
            <input
              id="reminder-date"
              type="date"
              className="reminder-input"
              value={date}
              onChange={(e) => {
                setDate(e.target.value)
                if (error) setError('')
              }}
              required
            />
          </div>

          <div className="reminder-field">
            <label htmlFor="reminder-time" className="reminder-label">
              Time
            </label>
            <input
              id="reminder-time"
              type="time"
              className="reminder-input"
              value={time}
              onChange={(e) => {
                setTime(e.target.value)
                if (error) setError('')
              }}
              required
            />
          </div>
        </div>

        <label className="reminder-checkbox-row">
          <input
            type="checkbox"
            checked={enabled}
            onChange={(e) => setEnabled(e.target.checked)}
          />
          <span>Enable this reminder</span>
        </label>

        {error && <p className="reminder-error">{error}</p>}
      </div>

      <div className="reminder-form-actions">
        <button
          type="button"
          className="reminder-btn reminder-btn-secondary"
          onClick={onCancel}
        >
          Cancel
        </button>
        <button
          type="submit"
          className="reminder-btn reminder-btn-primary"
          disabled={
            targetType !== 'standalone' && availableTargets.length === 0
          }
        >
          {submitLabel}
        </button>
      </div>
    </form>
  )
}
