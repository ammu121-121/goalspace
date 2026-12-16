import { useState, type FormEvent } from 'react'
import type { Goal } from '../types/goal'
import type { TaskDraft, TaskPriority, TaskType } from '../types/task'
import { getTodayDateString } from '../utils/date'

interface TaskFormProps {
  goals: Goal[]
  initialValues?: TaskDraft
  submitLabel: string
  formTitle: string
  onSubmit: (draft: TaskDraft) => void
  onCancel: () => void
}

export function TaskForm({
  goals,
  initialValues,
  submitLabel,
  formTitle,
  onSubmit,
  onCancel,
}: TaskFormProps) {
  const today = getTodayDateString()
  const [type, setType] = useState<TaskType>(
    initialValues?.type ?? 'specific-day',
  )
  const [title, setTitle] = useState(initialValues?.title ?? '')
  const [description, setDescription] = useState(
    initialValues?.description ?? '',
  )
  const [dueDate, setDueDate] = useState(initialValues?.dueDate || today)
  const [priority, setPriority] = useState<TaskPriority>(
    initialValues?.priority ?? 'medium',
  )
  const [goalId, setGoalId] = useState(initialValues?.goalId ?? '')
  const [error, setError] = useState('')

  const sortedGoals = [...goals].sort((a, b) =>
    a.status === b.status ? 0 : a.status === 'active' ? -1 : 1,
  )

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault()
    const trimmedTitle = title.trim()
    if (!trimmedTitle) {
      setError('Please enter a task title.')
      return
    }
    if (type === 'specific-day' && !dueDate) {
      setError('Please select a date for this Specific Day task.')
      return
    }

    onSubmit({
      type,
      title: trimmedTitle,
      description: description.trim(),
      dueDate: type === 'specific-day' ? dueDate : '',
      startDate:
        type === 'routine' ? initialValues?.startDate || today : undefined,
      paused: type === 'routine' ? initialValues?.paused ?? false : undefined,
      priority,
      goalId: goalId || undefined,
    })
  }

  return (
    <form className="task-form-card" onSubmit={handleSubmit} noValidate>
      <div className="task-form-header">
        <h3 className="task-form-title">{formTitle}</h3>
      </div>

      <div className="task-form-fields">
        <div className="form-field">
          <span className="form-label">Task type</span>
          <div className="task-type-toggle" role="group" aria-label="Task type">
            <button
              type="button"
              className={`task-type-btn ${type === 'specific-day' ? 'is-active' : ''}`}
              onClick={() => {
                setType('specific-day')
                if (!dueDate) setDueDate(today)
                if (error) setError('')
              }}
              aria-pressed={type === 'specific-day'}
            >
              Specific Day
            </button>
            <button
              type="button"
              className={`task-type-btn ${type === 'routine' ? 'is-active' : ''}`}
              onClick={() => {
                setType('routine')
                if (error) setError('')
              }}
              aria-pressed={type === 'routine'}
            >
              Daily Routine
            </button>
          </div>
          <p className="form-helper-text">
            {type === 'routine'
              ? 'Repeats every day with independent completion per date until paused or deleted.'
              : 'One-time task assigned to a specific calendar date.'}
          </p>
        </div>

        <div className="form-field">
          <label htmlFor="task-title" className="form-label">
            Title
          </label>
          <input
            id="task-title"
            type="text"
            className="form-input"
            placeholder={
              type === 'routine'
                ? 'e.g., Review daily priorities'
                : 'e.g., Finalize weekly sprint plan'
            }
            value={title}
            onChange={(e) => {
              setTitle(e.target.value)
              if (error) setError('')
            }}
            autoFocus
            required
          />
        </div>

        <div className="form-field">
          <label htmlFor="task-description" className="form-label">
            Description
          </label>
          <textarea
            id="task-description"
            className="form-input form-textarea"
            placeholder="Add context or notes (optional)"
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
        </div>

        <div className="form-row">
          {type === 'specific-day' && (
            <div className="form-field">
              <label htmlFor="task-due-date" className="form-label">
                Date
              </label>
              <input
                id="task-due-date"
                type="date"
                className="form-input"
                value={dueDate}
                onChange={(e) => {
                  setDueDate(e.target.value)
                  if (error) setError('')
                }}
                required
              />
            </div>
          )}

          <div className="form-field">
            <label htmlFor="task-priority" className="form-label">
              Priority
            </label>
            <select
              id="task-priority"
              className="form-input"
              value={priority}
              onChange={(e) => setPriority(e.target.value as TaskPriority)}
            >
              <option value="high">High</option>
              <option value="medium">Medium</option>
              <option value="low">Low</option>
            </select>
          </div>

          <div className="form-field">
            <label htmlFor="task-goal" className="form-label">
              Linked goal (optional)
            </label>
            <select
              id="task-goal"
              className="form-input"
              value={goalId}
              onChange={(e) => setGoalId(e.target.value)}
            >
              <option value="">None (independent task)</option>
              {sortedGoals.map((goal) => (
                <option key={goal.id} value={goal.id}>
                  {goal.title}
                  {goal.status !== 'active' ? ` (${goal.status})` : ''}
                </option>
              ))}
            </select>
          </div>
        </div>

        {error && <p className="form-error">{error}</p>}
      </div>

      <div className="task-form-actions">
        <button type="button" className="btn btn-secondary" onClick={onCancel}>
          Cancel
        </button>
        <button type="submit" className="btn btn-primary">
          {submitLabel}
        </button>
      </div>
    </form>
  )
}
