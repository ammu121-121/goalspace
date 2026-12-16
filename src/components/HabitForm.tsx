import { useState, type FormEvent } from 'react'
import type { HabitDraft, HabitScheduleType } from '../types/habit'
import { WEEKDAY_OPTIONS } from '../utils/habits'

interface HabitFormProps {
  initialValues?: HabitDraft
  formTitle: string
  submitLabel: string
  onSubmit: (draft: HabitDraft) => void
  onCancel: () => void
}

const DEFAULT_WEEKDAYS = [1, 3, 5]

export function HabitForm({
  initialValues,
  formTitle,
  submitLabel,
  onSubmit,
  onCancel,
}: HabitFormProps) {
  const [name, setName] = useState(initialValues?.name ?? '')
  const [description, setDescription] = useState(
    initialValues?.description ?? '',
  )
  const [scheduleType, setScheduleType] = useState<HabitScheduleType>(
    initialValues?.scheduleType ?? 'daily',
  )
  const [daysOfWeek, setDaysOfWeek] = useState<number[]>(
    initialValues?.daysOfWeek.length
      ? initialValues.daysOfWeek
      : DEFAULT_WEEKDAYS,
  )
  const [error, setError] = useState('')

  const handleToggleDay = (day: number) => {
    setDaysOfWeek((prev) =>
      prev.includes(day)
        ? prev.filter((d) => d !== day)
        : [...prev, day].sort((a, b) => a - b),
    )
    if (error) setError('')
  }

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault()
    const trimmedName = name.trim()
    if (!trimmedName) {
      setError('Please enter a habit name.')
      return
    }
    if (scheduleType === 'weekly' && daysOfWeek.length === 0) {
      setError('Please select at least one day for a weekly habit.')
      return
    }

    onSubmit({
      name: trimmedName,
      description: description.trim(),
      scheduleType,
      daysOfWeek: scheduleType === 'weekly' ? [...daysOfWeek].sort((a, b) => a - b) : [],
    })
  }

  return (
    <form className="habit-form-card" onSubmit={handleSubmit} noValidate>
      <h3 className="habit-form-title">{formTitle}</h3>

      <div className="habit-form-fields">
        <div className="habit-field">
          <label htmlFor="habit-name" className="habit-label">
            Habit name
          </label>
          <input
            id="habit-name"
            type="text"
            className="habit-input"
            placeholder="e.g., Read 20 pages, Morning walk"
            value={name}
            onChange={(e) => {
              setName(e.target.value)
              if (error) setError('')
            }}
            autoFocus
            required
          />
        </div>

        <div className="habit-field">
          <label htmlFor="habit-description" className="habit-label">
            Description (optional)
          </label>
          <input
            id="habit-description"
            type="text"
            className="habit-input"
            placeholder="Cue, target, or reminder for yourself"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
        </div>

        <div className="habit-field">
          <span className="habit-label">Schedule</span>
          <div className="habit-schedule-toggle">
            <button
              type="button"
              className={`habit-schedule-btn ${scheduleType === 'daily' ? 'is-active' : ''}`}
              onClick={() => {
                setScheduleType('daily')
                if (error) setError('')
              }}
            >
              Daily
            </button>
            <button
              type="button"
              className={`habit-schedule-btn ${scheduleType === 'weekly' ? 'is-active' : ''}`}
              onClick={() => {
                setScheduleType('weekly')
                if (error) setError('')
              }}
            >
              Weekly (selected days)
            </button>
          </div>
        </div>

        {scheduleType === 'weekly' && (
          <div className="habit-field">
            <span className="habit-label">Repeat on</span>
            <div className="weekday-picker" role="group" aria-label="Days of week">
              {WEEKDAY_OPTIONS.map((option) => {
                const isSelected = daysOfWeek.includes(option.day)
                return (
                  <button
                    key={option.day}
                    type="button"
                    className={`weekday-pill ${isSelected ? 'is-selected' : ''}`}
                    onClick={() => handleToggleDay(option.day)}
                    aria-pressed={isSelected}
                    aria-label={option.label}
                  >
                    {option.short}
                  </button>
                )
              })}
            </div>
          </div>
        )}

        {error && <p className="habit-error">{error}</p>}
      </div>

      <div className="habit-form-actions">
        <button
          type="button"
          className="habit-btn habit-btn-secondary"
          onClick={onCancel}
        >
          Cancel
        </button>
        <button type="submit" className="habit-btn habit-btn-primary">
          {submitLabel}
        </button>
      </div>
    </form>
  )
}
