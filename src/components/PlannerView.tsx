import { useState, type FormEvent } from 'react'
import type { Goal } from '../types/goal'
import type { Reminder, ReminderTargetType } from '../types/reminder'
import type { Task, TaskDraft, TaskPriority, TaskType } from '../types/task'
import type { Affirmation } from '../types/vision'
import { getAffirmationsForDate } from '../utils/affirmation'
import {
  addDays,
  formatDuration,
  formatPlannerHeadingDate,
  formatReminderDateTime,
  formatShortDate,
  formatTime,
  getTodayDateString,
} from '../utils/date'
import {
  getDayTaskProgress,
  isTaskCompleted,
  isTaskCompletedOnDate,
  isTaskScheduledOnDate,
} from '../utils/tasks'
import {
  BellIcon,
  CheckIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  ClockIcon,
  PauseIcon,
  PlusIcon,
  RepeatIcon,
  SparkleIcon,
} from './Icons'
import './PlannerView.css'

interface PlannerViewProps {
  tasks: Task[]
  goals: Goal[]
  reminders: Reminder[]
  affirmations: Affirmation[]
  onAddTask: (draft: TaskDraft) => void
  onToggleComplete: (taskId: string, dateString?: string) => void
  onUpdateTaskFields: (taskId: string, patch: Partial<Task>) => void
  onSetReminder: (targetType: ReminderTargetType, targetId: string) => void
}

const PRIORITY_LABELS: Record<TaskPriority, string> = {
  high: 'High',
  medium: 'Medium',
  low: 'Low',
}

export function PlannerView({
  tasks,
  goals,
  reminders,
  affirmations,
  onAddTask,
  onToggleComplete,
  onUpdateTaskFields,
  onSetReminder,
}: PlannerViewProps) {
  const today = getTodayDateString()
  const [selectedDate, setSelectedDate] = useState<string>(today)

  // Add planned task form state
  const [isAdding, setIsAdding] = useState(false)
  const [planType, setPlanType] = useState<TaskType>('specific-day')
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [planDate, setPlanDate] = useState(today)
  const [startTime, setStartTime] = useState('')
  const [durationMinutes, setDurationMinutes] = useState('30')
  const [priority, setPriority] = useState<TaskPriority>('medium')
  const [goalId, setGoalId] = useState('')
  const [formError, setFormError] = useState('')

  // Schedule existing task state
  const [existingTaskId, setExistingTaskId] = useState('')
  const [existingStartTime, setExistingStartTime] = useState('')
  const [existingDuration, setExistingDuration] = useState('30')

  // Reschedule inline state
  const [reschedulingId, setReschedulingId] = useState<string | null>(null)
  const [rescheduleDate, setRescheduleDate] = useState('')
  const [rescheduleTime, setRescheduleTime] = useState('')

  const goalById = new Map(goals.map((g) => [g.id, g]))
  const activeGoals = goals.filter((g) => g.status === 'active')
  const goalsDueOnDate = activeGoals.filter(
    (g) => g.targetDate === selectedDate,
  )
  const scheduledAffirmations = getAffirmationsForDate(
    affirmations,
    selectedDate,
  )

  const sortScheduledTasks = (list: Task[]) =>
    [...list].sort((a, b) => {
      const doneA = isTaskCompletedOnDate(a, selectedDate)
      const doneB = isTaskCompletedOnDate(b, selectedDate)
      if (doneA !== doneB) return doneA ? 1 : -1
      const timeA = a.startTime || '99:99'
      const timeB = b.startTime || '99:99'
      if (timeA !== timeB) return timeA.localeCompare(timeB)
      return a.createdAt.localeCompare(b.createdAt)
    })

  const dayTasks = sortScheduledTasks(
    tasks.filter((task) => isTaskScheduledOnDate(task, selectedDate)),
  )
  const routineTasks = dayTasks.filter((t) => t.type === 'routine')
  const specificDayTasks = dayTasks.filter((t) => t.type === 'specific-day')

  const overdueTasks =
    selectedDate === today
      ? tasks.filter(
          (task) =>
            task.type === 'specific-day' &&
            !isTaskCompleted(task, today) &&
            task.dueDate &&
            task.dueDate < today,
        )
      : []

  const schedulableTasks = tasks.filter(
    (task) =>
      task.type === 'specific-day' &&
      !isTaskCompleted(task, today) &&
      task.dueDate !== selectedDate,
  )

  const {
    completed: completedCount,
    total: totalCount,
    percent: progressPercent,
    totalMinutes,
  } = getDayTaskProgress(tasks, selectedDate)

  const handleChangeDate = (nextDate: string) => {
    setSelectedDate(nextDate)
    setPlanDate(nextDate)
    setReschedulingId(null)
  }

  const handleOpenAddForm = () => {
    setPlanDate(selectedDate)
    setPlanType('specific-day')
    setFormError('')
    setIsAdding(true)
  }

  const handleCreatePlannedTask = (event: FormEvent) => {
    event.preventDefault()
    const trimmedTitle = title.trim()
    if (!trimmedTitle) {
      setFormError('Please enter a task title.')
      return
    }
    if (planType === 'specific-day' && !(planDate || selectedDate)) {
      setFormError('Please choose a date for this Specific Day task.')
      return
    }

    const parsedDuration = Number(durationMinutes)
    onAddTask({
      type: planType,
      title: trimmedTitle,
      description: description.trim(),
      dueDate: planType === 'specific-day' ? planDate || selectedDate : '',
      startDate: planType === 'routine' ? selectedDate : undefined,
      paused: planType === 'routine' ? false : undefined,
      priority,
      startTime: startTime || undefined,
      durationMinutes:
        Number.isFinite(parsedDuration) && parsedDuration > 0
          ? parsedDuration
          : undefined,
      goalId: goalId || undefined,
    })

    setTitle('')
    setDescription('')
    setStartTime('')
    setDurationMinutes('30')
    setPriority('medium')
    setGoalId('')
    setFormError('')
    setIsAdding(false)
  }

  const handleScheduleExisting = (event: FormEvent) => {
    event.preventDefault()
    if (!existingTaskId) return
    const parsedDuration = Number(existingDuration)
    onUpdateTaskFields(existingTaskId, {
      dueDate: selectedDate,
      startTime: existingStartTime || undefined,
      durationMinutes:
        Number.isFinite(parsedDuration) && parsedDuration > 0
          ? parsedDuration
          : undefined,
    })
    setExistingTaskId('')
    setExistingStartTime('')
    setExistingDuration('30')
  }

  const handleOpenReschedule = (task: Task) => {
    setReschedulingId(task.id)
    setRescheduleDate(addDays(task.dueDate || selectedDate, 1))
    setRescheduleTime(task.startTime ?? '')
  }

  const handleApplyReschedule = (event: FormEvent, taskId: string) => {
    event.preventDefault()
    if (!rescheduleDate) return
    onUpdateTaskFields(taskId, {
      dueDate: rescheduleDate,
      startTime: rescheduleTime || undefined,
    })
    setReschedulingId(null)
  }

  const handleQuickReschedule = (taskId: string, targetDate: string) => {
    onUpdateTaskFields(taskId, { dueDate: targetDate })
    if (reschedulingId === taskId) {
      setReschedulingId(null)
    }
  }

  const renderPlannedCard = (task: Task) => {
    const linkedGoal = task.goalId ? goalById.get(task.goalId) : null
    const taskReminder = reminders.find(
      (r) =>
        r.targetType === 'task' &&
        r.targetId === task.id &&
        r.enabled &&
        !r.completed,
    )
    const isRescheduling = reschedulingId === task.id
    const isCompleted = isTaskCompletedOnDate(task, selectedDate)
    const isRoutine = task.type === 'routine'

    return (
      <li
        key={task.id}
        className={`planner-task-card ${isCompleted ? 'is-completed' : ''}`}
      >
        <div className="planner-task-main">
          <button
            type="button"
            className={`planner-checkbox ${isCompleted ? 'is-checked' : ''}`}
            onClick={() => onToggleComplete(task.id, selectedDate)}
            aria-label={
              isCompleted
                ? `Mark "${task.title}" as pending`
                : `Mark "${task.title}" as completed`
            }
            aria-pressed={isCompleted}
          >
            {isCompleted && <CheckIcon />}
          </button>

          <div className="planner-task-body">
            <div className="planner-task-top">
              <span className="planner-task-title">{task.title}</span>

              <div className="planner-task-badges">
                {isRoutine && (
                  <span className="planner-routine-badge">
                    <RepeatIcon size={11} />
                    <span>Routine</span>
                  </span>
                )}

                {(task.startTime || task.durationMinutes) && (
                  <span className="planner-time-badge">
                    <ClockIcon size={12} />
                    <span>
                      {task.startTime ? formatTime(task.startTime) : 'Anytime'}
                      {task.durationMinutes
                        ? ` · ${formatDuration(task.durationMinutes)}`
                        : ''}
                    </span>
                  </span>
                )}

                <span className={`planner-priority-badge priority-${task.priority}`}>
                  {PRIORITY_LABELS[task.priority]}
                </span>

                {linkedGoal && (
                  <span className="planner-goal-badge">{linkedGoal.title}</span>
                )}

                {taskReminder && (
                  <span className="reminder-inline-badge">
                    <BellIcon size={12} />
                    <span>
                      {formatReminderDateTime(
                        taskReminder.date,
                        taskReminder.time,
                      )}
                    </span>
                  </span>
                )}
              </div>
            </div>

            {task.description && (
              <p className="planner-task-description">{task.description}</p>
            )}
          </div>

          {!isCompleted && (
            <div className="planner-task-actions">
              <button
                type="button"
                className="planner-icon-btn"
                onClick={() => onSetReminder('task', task.id)}
                aria-label={`Set reminder for "${task.title}"`}
                title="Set reminder"
              >
                <BellIcon size={15} />
              </button>
              {isRoutine ? (
                <button
                  type="button"
                  className="planner-icon-btn"
                  onClick={() => onUpdateTaskFields(task.id, { paused: true })}
                  aria-label={`Pause routine "${task.title}"`}
                  title="Pause routine"
                >
                  <PauseIcon size={14} />
                </button>
              ) : (
                <button
                  type="button"
                  className="planner-btn planner-btn-secondary planner-btn-sm"
                  onClick={() =>
                    isRescheduling
                      ? setReschedulingId(null)
                      : handleOpenReschedule(task)
                  }
                >
                  {isRescheduling ? 'Close' : 'Reschedule'}
                </button>
              )}
            </div>
          )}
        </div>

        {isRescheduling && !isCompleted && !isRoutine && (
          <form
            className="planner-reschedule-bar"
            onSubmit={(e) => handleApplyReschedule(e, task.id)}
          >
            <input
              type="date"
              className="planner-input planner-reschedule-input"
              value={rescheduleDate}
              onChange={(e) => setRescheduleDate(e.target.value)}
              aria-label="New date"
              required
            />
            <input
              type="time"
              className="planner-input planner-reschedule-time"
              value={rescheduleTime}
              onChange={(e) => setRescheduleTime(e.target.value)}
              aria-label="New start time"
            />
            <button
              type="button"
              className="planner-btn planner-btn-secondary planner-btn-sm"
              onClick={() =>
                handleQuickReschedule(task.id, addDays(selectedDate, 1))
              }
            >
              Tomorrow
            </button>
            <button
              type="submit"
              className="planner-btn planner-btn-primary planner-btn-sm"
            >
              Move
            </button>
          </form>
        )}
      </li>
    )
  }

  return (
    <section aria-labelledby="planner-heading" className="planner-section">
      <div className="planner-header">
        <div className="page-header planner-page-header">
          <h2 id="planner-heading" className="page-title">
            Daily Planner
          </h2>
          <p className="page-description">
            {formatPlannerHeadingDate(selectedDate)}
          </p>
        </div>

        <div className="planner-date-controls">
          <div className="date-nav-group">
            <button
              type="button"
              className="planner-icon-btn"
              onClick={() => handleChangeDate(addDays(selectedDate, -1))}
              aria-label="Previous day"
            >
              <ChevronLeftIcon />
            </button>
            <input
              type="date"
              className="planner-date-input"
              value={selectedDate}
              onChange={(e) => {
                if (e.target.value) handleChangeDate(e.target.value)
              }}
              aria-label="Select planner date"
            />
            <button
              type="button"
              className="planner-icon-btn"
              onClick={() => handleChangeDate(addDays(selectedDate, 1))}
              aria-label="Next day"
            >
              <ChevronRightIcon />
            </button>
          </div>

          <button
            type="button"
            className="planner-btn planner-btn-secondary"
            onClick={() => handleChangeDate(today)}
            disabled={selectedDate === today}
          >
            Today
          </button>

          {!isAdding && (
            <button
              type="button"
              className="planner-btn planner-btn-primary"
              onClick={handleOpenAddForm}
            >
              <PlusIcon />
              <span>Plan task</span>
            </button>
          )}
        </div>
      </div>

      {/* Daily Progress Summary */}
      <div className="planner-progress-card">
        <div className="planner-progress-top">
          <div className="planner-progress-stats">
            <span className="planner-progress-title">Daily progress</span>
            <span className="planner-progress-meta">
              {totalCount === 0
                ? 'No tasks planned for this day'
                : `${completedCount} of ${totalCount} tasks completed`}
              {totalMinutes > 0 && ` · ${formatDuration(totalMinutes)} planned`}
            </span>
          </div>
          <span className="planner-progress-percent">{progressPercent}%</span>
        </div>

        <div
          className="planner-progress-track"
          role="progressbar"
          aria-valuenow={progressPercent}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label="Daily task completion progress"
        >
          <div
            className="planner-progress-fill"
            style={{ width: `${progressPercent}%` }}
          />
        </div>

        {goalsDueOnDate.length > 0 && (
          <div className="planner-goals-strip">
            <span className="planner-goals-strip-label">Goals due:</span>
            {goalsDueOnDate.map((goal) => (
              <span key={goal.id} className="planner-goal-chip">
                {goal.title}
              </span>
            ))}
          </div>
        )}

        {scheduledAffirmations.length > 0 && (
          <div className="planner-affirmation-strip">
            <SparkleIcon size={13} />
            <span>&ldquo;{scheduledAffirmations[0].text}&rdquo;</span>
          </div>
        )}
      </div>

      {/* Plan New Task Form */}
      {isAdding && (
        <form
          className="planner-form-card"
          onSubmit={handleCreatePlannedTask}
          noValidate
        >
          <h3 className="planner-form-title">Plan a task</h3>

          <div className="planner-form-grid">
            <div className="planner-field planner-field-full">
              <span className="planner-label">Task type</span>
              <div className="planner-type-toggle">
                <button
                  type="button"
                  className={`planner-type-btn ${planType === 'specific-day' ? 'is-active' : ''}`}
                  onClick={() => setPlanType('specific-day')}
                  aria-pressed={planType === 'specific-day'}
                >
                  Specific Day
                </button>
                <button
                  type="button"
                  className={`planner-type-btn ${planType === 'routine' ? 'is-active' : ''}`}
                  onClick={() => setPlanType('routine')}
                  aria-pressed={planType === 'routine'}
                >
                  Daily Routine
                </button>
              </div>
            </div>

            <div className="planner-field planner-field-full">
              <label htmlFor="plan-title" className="planner-label">
                Title
              </label>
              <input
                id="plan-title"
                type="text"
                className="planner-input"
                placeholder={
                  planType === 'routine'
                    ? 'e.g., Morning hydration & review'
                    : 'e.g., Draft Q1 milestone checklist'
                }
                value={title}
                onChange={(e) => {
                  setTitle(e.target.value)
                  if (formError) setFormError('')
                }}
                autoFocus
                required
              />
              {formError && <p className="planner-error">{formError}</p>}
            </div>

            {planType === 'specific-day' && (
              <div className="planner-field">
                <label htmlFor="plan-date" className="planner-label">
                  Date
                </label>
                <input
                  id="plan-date"
                  type="date"
                  className="planner-input"
                  value={planDate}
                  onChange={(e) => setPlanDate(e.target.value)}
                />
              </div>
            )}

            <div className="planner-field">
              <label htmlFor="plan-time" className="planner-label">
                Start time
              </label>
              <input
                id="plan-time"
                type="time"
                className="planner-input"
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
              />
            </div>

            <div className="planner-field">
              <label htmlFor="plan-duration" className="planner-label">
                Duration (min)
              </label>
              <input
                id="plan-duration"
                type="number"
                min={5}
                max={720}
                step={5}
                className="planner-input"
                value={durationMinutes}
                onChange={(e) => setDurationMinutes(e.target.value)}
              />
            </div>

            <div className="planner-field">
              <label htmlFor="plan-priority" className="planner-label">
                Priority
              </label>
              <select
                id="plan-priority"
                className="planner-input"
                value={priority}
                onChange={(e) => setPriority(e.target.value as TaskPriority)}
              >
                <option value="high">High</option>
                <option value="medium">Medium</option>
                <option value="low">Low</option>
              </select>
            </div>

            <div className="planner-field">
              <label htmlFor="plan-goal" className="planner-label">
                Linked goal (optional)
              </label>
              <select
                id="plan-goal"
                className="planner-input"
                value={goalId}
                onChange={(e) => setGoalId(e.target.value)}
              >
                <option value="">None</option>
                {goals.map((goal) => (
                  <option key={goal.id} value={goal.id}>
                    {goal.title}
                  </option>
                ))}
              </select>
            </div>

            <div className="planner-field planner-field-full">
              <label htmlFor="plan-description" className="planner-label">
                Notes (optional)
              </label>
              <input
                id="plan-description"
                type="text"
                className="planner-input"
                placeholder="Any context for this block"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
            </div>
          </div>

          <div className="planner-form-actions">
            <button
              type="button"
              className="planner-btn planner-btn-secondary"
              onClick={() => setIsAdding(false)}
            >
              Cancel
            </button>
            <button type="submit" className="planner-btn planner-btn-primary">
              Add to schedule
            </button>
          </div>
        </form>
      )}

      {/* Schedule an Existing Specific-Day Task */}
      {schedulableTasks.length > 0 && (
        <form className="planner-assign-bar" onSubmit={handleScheduleExisting}>
          <select
            className="planner-input planner-assign-select"
            value={existingTaskId}
            onChange={(e) => setExistingTaskId(e.target.value)}
            aria-label="Schedule an existing task for this date"
          >
            <option value="">Schedule an existing task...</option>
            {schedulableTasks.map((task) => (
              <option key={task.id} value={task.id}>
                {task.title}
                {task.dueDate ? ` (${formatShortDate(task.dueDate)})` : ''}
              </option>
            ))}
          </select>

          <input
            type="time"
            className="planner-input planner-assign-time"
            value={existingStartTime}
            onChange={(e) => setExistingStartTime(e.target.value)}
            aria-label="Start time for existing task"
          />

          <input
            type="number"
            min={5}
            max={720}
            step={5}
            className="planner-input planner-assign-duration"
            value={existingDuration}
            onChange={(e) => setExistingDuration(e.target.value)}
            aria-label="Estimated duration in minutes"
            title="Estimated duration (minutes)"
          />

          <button
            type="submit"
            className="planner-btn planner-btn-secondary"
            disabled={!existingTaskId}
          >
            Add to day
          </button>
        </form>
      )}

      {/* Overdue Tasks Banner when viewing Today */}
      {overdueTasks.length > 0 && (
        <div className="planner-overdue-card">
          <div className="planner-overdue-header">
            <span className="planner-overdue-title">
              Overdue specific-day tasks ({overdueTasks.length})
            </span>
          </div>
          <ul className="planner-overdue-list">
            {overdueTasks.map((task) => (
              <li key={task.id} className="planner-overdue-item">
                <div className="planner-overdue-info">
                  <span className="planner-overdue-task-title">
                    {task.title}
                  </span>
                  <span className="planner-overdue-date">
                    Was due {formatShortDate(task.dueDate)}
                  </span>
                </div>
                <button
                  type="button"
                  className="planner-btn planner-btn-secondary planner-btn-sm"
                  onClick={() => handleQuickReschedule(task.id, today)}
                >
                  Move to today
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Day Schedule Sections */}
      {dayTasks.length === 0 ? (
        <div className="planner-empty">
          <p className="planner-empty-title">No tasks scheduled for this day</p>
          <p className="planner-empty-hint">
            Plan a Specific Day task, add a Daily Routine, or pull an existing
            task into your schedule above.
          </p>
        </div>
      ) : (
        <div className="planner-groups">
          {routineTasks.length > 0 && (
            <div className="planner-group">
              <div className="planner-group-header">
                <h3 className="planner-group-title">
                  Daily Routines ({routineTasks.length})
                </h3>
                <span className="planner-group-subtitle">
                  Tracked independently for {formatShortDate(selectedDate)}
                </span>
              </div>
              <ul className="planner-list">
                {routineTasks.map(renderPlannedCard)}
              </ul>
            </div>
          )}

          {specificDayTasks.length > 0 && (
            <div className="planner-group">
              <div className="planner-group-header">
                <h3 className="planner-group-title">
                  Specific Day Tasks ({specificDayTasks.length})
                </h3>
                <span className="planner-group-subtitle">
                  Assigned to {formatShortDate(selectedDate)}
                </span>
              </div>
              <ul className="planner-list">
                {specificDayTasks.map(renderPlannedCard)}
              </ul>
            </div>
          )}
        </div>
      )}
    </section>
  )
}
