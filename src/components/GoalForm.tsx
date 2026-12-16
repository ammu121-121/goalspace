import { useState, type FormEvent } from 'react'
import type { GoalDraft, GoalStatus } from '../types/goal'

interface GoalFormProps {
  initialValues?: GoalDraft
  submitLabel: string
  formTitle: string
  onSubmit: (draft: GoalDraft) => void
  onCancel: () => void
}

const DEFAULT_DRAFT: GoalDraft = {
  title: '',
  description: '',
  category: '',
  targetDate: '',
  status: 'active',
}

export function GoalForm({
  initialValues,
  submitLabel,
  formTitle,
  onSubmit,
  onCancel,
}: GoalFormProps) {
  const [title, setTitle] = useState(initialValues?.title ?? DEFAULT_DRAFT.title)
  const [description, setDescription] = useState(
    initialValues?.description ?? DEFAULT_DRAFT.description,
  )
  const [category, setCategory] = useState(
    initialValues?.category ?? DEFAULT_DRAFT.category,
  )
  const [targetDate, setTargetDate] = useState(
    initialValues?.targetDate ?? DEFAULT_DRAFT.targetDate,
  )
  const [status, setStatus] = useState<GoalStatus>(
    initialValues?.status ?? DEFAULT_DRAFT.status,
  )
  const [error, setError] = useState('')

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault()
    const trimmedTitle = title.trim()
    if (!trimmedTitle) {
      setError('Please enter a goal title.')
      return
    }

    onSubmit({
      title: trimmedTitle,
      description: description.trim(),
      category: category.trim(),
      targetDate,
      status,
    })
  }

  return (
    <form className="goal-form-card" onSubmit={handleSubmit} noValidate>
      <div className="goal-form-header">
        <h3 className="goal-form-title">{formTitle}</h3>
      </div>

      <div className="goal-form-fields">
        <div className="goal-field">
          <label htmlFor="goal-title" className="goal-label">
            Title
          </label>
          <input
            id="goal-title"
            type="text"
            className="goal-input"
            placeholder="e.g., Launch personal portfolio"
            value={title}
            onChange={(e) => {
              setTitle(e.target.value)
              if (error) setError('')
            }}
            autoFocus
            required
          />
          {error && <p className="goal-error">{error}</p>}
        </div>

        <div className="goal-field">
          <label htmlFor="goal-description" className="goal-label">
            Description
          </label>
          <textarea
            id="goal-description"
            className="goal-input goal-textarea"
            placeholder="Describe what success looks like (optional)"
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
        </div>

        <div className="goal-form-row">
          <div className="goal-field">
            <label htmlFor="goal-category" className="goal-label">
              Category
            </label>
            <input
              id="goal-category"
              type="text"
              className="goal-input"
              placeholder="e.g., Career, Health, Learning"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
            />
          </div>

          <div className="goal-field">
            <label htmlFor="goal-target-date" className="goal-label">
              Target date
            </label>
            <input
              id="goal-target-date"
              type="date"
              className="goal-input"
              value={targetDate}
              onChange={(e) => setTargetDate(e.target.value)}
            />
          </div>

          <div className="goal-field">
            <label htmlFor="goal-status" className="goal-label">
              Status
            </label>
            <select
              id="goal-status"
              className="goal-input"
              value={status}
              onChange={(e) => setStatus(e.target.value as GoalStatus)}
            >
              <option value="active">Active</option>
              <option value="completed">Completed</option>
              <option value="paused">Paused</option>
            </select>
          </div>
        </div>
      </div>

      <div className="goal-form-actions">
        <button
          type="button"
          className="goal-btn goal-btn-secondary"
          onClick={onCancel}
        >
          Cancel
        </button>
        <button type="submit" className="goal-btn goal-btn-primary">
          {submitLabel}
        </button>
      </div>
    </form>
  )
}
