import { useState, type DragEvent } from 'react'
import type { Goal } from '../types/goal'
import type {
  EisenhowerQuadrant,
  Task,
  TaskFilter,
  TaskPriority,
} from '../types/task'
import { formatShortDate, getTodayDateString } from '../utils/date'
import {
  isTaskCompleted,
  isTaskOverdue,
  isTaskScheduledOnDate,
} from '../utils/tasks'
import { CheckIcon } from './Icons'
import './MatrixView.css'

type MatrixDateScope = 'today' | 'overdue' | 'upcoming' | 'all'

interface MatrixViewProps {
  tasks: Task[]
  goals: Goal[]
  onToggleComplete: (taskId: string) => void
  onUpdateTaskFields: (taskId: string, patch: Partial<Task>) => void
}

interface QuadrantConfig {
  id: EisenhowerQuadrant
  title: string
  subtitle: string
  urgent: boolean
  important: boolean
}

const QUADRANTS: QuadrantConfig[] = [
  {
    id: 'do-first',
    title: 'Do First',
    subtitle: 'Urgent · Important',
    urgent: true,
    important: true,
  },
  {
    id: 'schedule',
    title: 'Schedule',
    subtitle: 'Not Urgent · Important',
    urgent: false,
    important: true,
  },
  {
    id: 'delegate',
    title: 'Delegate',
    subtitle: 'Urgent · Not Important',
    urgent: true,
    important: false,
  },
  {
    id: 'eliminate',
    title: 'Eliminate',
    subtitle: 'Not Urgent · Not Important',
    urgent: false,
    important: false,
  },
]

const PRIORITY_LABELS: Record<TaskPriority, string> = {
  high: 'High',
  medium: 'Medium',
  low: 'Low',
}

function getTaskQuadrant(task: Task): EisenhowerQuadrant | null {
  if (typeof task.urgent !== 'boolean' || typeof task.important !== 'boolean') {
    return null
  }
  if (task.urgent && task.important) return 'do-first'
  if (!task.urgent && task.important) return 'schedule'
  if (task.urgent && !task.important) return 'delegate'
  return 'eliminate'
}

function resolveQuadrantLabel(urgent: boolean, important: boolean): string {
  const match = QUADRANTS.find(
    (q) => q.urgent === urgent && q.important === important,
  )
  return match ? match.title : 'Do First'
}

export function MatrixView({
  tasks,
  goals,
  onToggleComplete,
  onUpdateTaskFields,
}: MatrixViewProps) {
  const [filter, setFilter] = useState<TaskFilter>('all')
  const [dateScope, setDateScope] = useState<MatrixDateScope>('today')
  const [draggedTaskId, setDraggedTaskId] = useState<string | null>(null)
  const [dragOverQuadrant, setDragOverQuadrant] =
    useState<EisenhowerQuadrant | null>(null)

  // Local urgency/importance selections for unassigned tasks before applying
  const [draftAssignments, setDraftAssignments] = useState<
    Record<string, { urgent: boolean; important: boolean }>
  >({})

  const today = getTodayDateString()
  const goalById = new Map(goals.map((g) => [g.id, g.title]))

  const overdueCount = tasks.filter((t) => isTaskOverdue(t, today)).length
  const upcomingCount = tasks.filter(
    (t) =>
      t.type === 'specific-day' &&
      Boolean(t.dueDate) &&
      t.dueDate > today,
  ).length

  const matchesDateScope = (task: Task): boolean => {
    if (dateScope === 'today') {
      return isTaskScheduledOnDate(task, today)
    }
    if (dateScope === 'overdue') {
      return isTaskOverdue(task, today)
    }
    if (dateScope === 'upcoming') {
      return (
        task.type === 'specific-day' &&
        Boolean(task.dueDate) &&
        task.dueDate > today
      )
    }
    return true
  }

  const visibleTasks = tasks.filter((task) => {
    if (!matchesDateScope(task)) return false
    const done = isTaskCompleted(task, today)
    if (filter === 'pending') return !done
    if (filter === 'completed') return done
    return true
  })

  const unassignedTasks = visibleTasks.filter(
    (task) => getTaskQuadrant(task) === null,
  )

  const getDraft = (task: Task) =>
    draftAssignments[task.id] ?? {
      urgent: task.priority === 'high',
      important: task.priority !== 'low',
    }

  const toggleDraftFlag = (
    task: Task,
    field: 'urgent' | 'important',
  ) => {
    const current = getDraft(task)
    setDraftAssignments((prev) => ({
      ...prev,
      [task.id]: {
        ...current,
        [field]: !current[field],
      },
    }))
  }

  const handleAssignFromDraft = (task: Task) => {
    const draft = getDraft(task)
    onUpdateTaskFields(task.id, {
      urgent: draft.urgent,
      important: draft.important,
    })
  }

  const handleMoveToQuadrant = (
    taskId: string,
    target: EisenhowerQuadrant | 'unassigned',
  ) => {
    if (target === 'unassigned') {
      onUpdateTaskFields(taskId, {
        urgent: undefined,
        important: undefined,
      })
      return
    }
    const config = QUADRANTS.find((q) => q.id === target)
    if (!config) return
    onUpdateTaskFields(taskId, {
      urgent: config.urgent,
      important: config.important,
    })
  }

  const handleDragStart = (
    event: DragEvent<HTMLLIElement>,
    taskId: string,
  ) => {
    setDraggedTaskId(taskId)
    event.dataTransfer.setData('text/plain', taskId)
    event.dataTransfer.effectAllowed = 'move'
  }

  const handleDragOver = (
    event: DragEvent<HTMLDivElement>,
    quadrantId: EisenhowerQuadrant,
  ) => {
    event.preventDefault()
    event.dataTransfer.dropEffect = 'move'
    if (dragOverQuadrant !== quadrantId) {
      setDragOverQuadrant(quadrantId)
    }
  }

  const handleDrop = (
    event: DragEvent<HTMLDivElement>,
    quadrantId: EisenhowerQuadrant,
  ) => {
    event.preventDefault()
    const droppedId = event.dataTransfer.getData('text/plain') || draggedTaskId
    setDraggedTaskId(null)
    setDragOverQuadrant(null)
    if (droppedId) {
      handleMoveToQuadrant(droppedId, quadrantId)
    }
  }

  return (
    <section aria-labelledby="matrix-heading" className="matrix-section">
      <div className="matrix-header">
        <div className="page-header matrix-page-header">
          <h2 id="matrix-heading" className="page-title">
            Eisenhower Matrix
          </h2>
          <p className="page-description">
            Prioritize tasks by urgency and importance across four quadrants.
          </p>
        </div>

        <div className="matrix-filter-controls">
          <div
            className="matrix-filter-group"
            role="tablist"
            aria-label="Filter matrix tasks by schedule"
          >
            {(
              [
                { id: 'today', label: 'Today & Routines' },
                {
                  id: 'overdue',
                  label:
                    overdueCount > 0 ? `Overdue (${overdueCount})` : 'Overdue',
                },
                {
                  id: 'upcoming',
                  label:
                    upcomingCount > 0
                      ? `Upcoming (${upcomingCount})`
                      : 'Upcoming',
                },
                { id: 'all', label: 'All Dates' },
              ] as { id: MatrixDateScope; label: string }[]
            ).map((option) => (
              <button
                key={option.id}
                type="button"
                role="tab"
                aria-selected={dateScope === option.id}
                className={`matrix-filter-tab ${dateScope === option.id ? 'is-active' : ''} ${option.id === 'overdue' && overdueCount > 0 ? 'has-overdue' : ''}`}
                onClick={() => setDateScope(option.id)}
              >
                {option.label}
              </button>
            ))}
          </div>

          <div
            className="matrix-filter-group"
            role="tablist"
            aria-label="Filter matrix tasks by status"
          >
            {(['all', 'pending', 'completed'] as TaskFilter[]).map((option) => (
              <button
                key={option}
                type="button"
                role="tab"
                aria-selected={filter === option}
                className={`matrix-filter-tab ${filter === option ? 'is-active' : ''}`}
                onClick={() => setFilter(option)}
              >
                {option.charAt(0).toUpperCase() + option.slice(1)}
              </button>
            ))}
          </div>
        </div>
      </div>

      {dateScope === 'today' && overdueCount > 0 && (
        <div className="matrix-overdue-notice">
          <span>
            {overdueCount}{' '}
            {overdueCount === 1
              ? 'specific-day task from an earlier date is overdue'
              : 'specific-day tasks from earlier dates are overdue'}{' '}
            and separated from today&apos;s view.
          </span>
          <button
            type="button"
            className="matrix-notice-btn"
            onClick={() => setDateScope('overdue')}
          >
            Review Overdue →
          </button>
        </div>
      )}

      {/* Unassigned Tasks Panel */}
      {unassignedTasks.length > 0 && (
        <div className="matrix-unassigned-card">
          <div className="matrix-unassigned-header">
            <h3 className="matrix-unassigned-title">
              Unassigned tasks ({unassignedTasks.length})
            </h3>
            <p className="matrix-unassigned-hint">
              Choose urgency and importance to place each task into a quadrant.
            </p>
          </div>

          <ul className="matrix-unassigned-list">
            {unassignedTasks.map((task) => {
              const draft = getDraft(task)
              const targetLabel = resolveQuadrantLabel(
                draft.urgent,
                draft.important,
              )
              const taskDone = isTaskCompleted(task, today)
              const overdue = isTaskOverdue(task, today)

              return (
                <li
                  key={task.id}
                  className={`matrix-unassigned-item ${taskDone ? 'is-completed' : ''}`}
                >
                  <div className="matrix-unassigned-left">
                    <button
                      type="button"
                      className={`matrix-checkbox ${taskDone ? 'is-checked' : ''}`}
                      onClick={() => onToggleComplete(task.id)}
                      aria-label={
                        taskDone
                          ? `Mark "${task.title}" as pending`
                          : `Mark "${task.title}" as completed`
                      }
                      aria-pressed={taskDone}
                    >
                      {taskDone && <CheckIcon />}
                    </button>
                    <div className="matrix-unassigned-info">
                      <span className="matrix-task-title">{task.title}</span>
                      <div className="matrix-task-meta">
                        <span
                          className={`matrix-priority-badge priority-${task.priority}`}
                        >
                          {PRIORITY_LABELS[task.priority]}
                        </span>
                        {overdue && (
                          <span className="matrix-overdue-pill">Overdue</span>
                        )}
                        {task.dueDate && (
                          <span className="matrix-meta-pill">
                            Due {formatShortDate(task.dueDate)}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="matrix-unassigned-controls">
                    <button
                      type="button"
                      className={`matrix-toggle-pill ${draft.urgent ? 'is-selected' : ''}`}
                      onClick={() => toggleDraftFlag(task, 'urgent')}
                      aria-pressed={draft.urgent}
                    >
                      Urgent
                    </button>
                    <button
                      type="button"
                      className={`matrix-toggle-pill ${draft.important ? 'is-selected' : ''}`}
                      onClick={() => toggleDraftFlag(task, 'important')}
                      aria-pressed={draft.important}
                    >
                      Important
                    </button>
                    <button
                      type="button"
                      className="matrix-assign-btn"
                      onClick={() => handleAssignFromDraft(task)}
                    >
                      Assign → {targetLabel}
                    </button>
                  </div>
                </li>
              )
            })}
          </ul>
        </div>
      )}

      {/* 2x2 Eisenhower Grid */}
      <div className="matrix-grid">
        {QUADRANTS.map((quadrant) => {
          const quadrantTasks = visibleTasks.filter(
            (task) => getTaskQuadrant(task) === quadrant.id,
          )
          const isDropTarget = dragOverQuadrant === quadrant.id

          return (
            <div
              key={quadrant.id}
              className={`matrix-quadrant quadrant-${quadrant.id} ${isDropTarget ? 'is-drag-over' : ''}`}
              onDragOver={(e) => handleDragOver(e, quadrant.id)}
              onDragLeave={() => {
                if (dragOverQuadrant === quadrant.id) {
                  setDragOverQuadrant(null)
                }
              }}
              onDrop={(e) => handleDrop(e, quadrant.id)}
            >
              <div className="quadrant-header">
                <div>
                  <h3 className="quadrant-title">{quadrant.title}</h3>
                  <p className="quadrant-subtitle">{quadrant.subtitle}</p>
                </div>
                <span className="quadrant-count">{quadrantTasks.length}</span>
              </div>

              {quadrantTasks.length === 0 ? (
                <div className="quadrant-empty">
                  <p>No tasks in this quadrant</p>
                </div>
              ) : (
                <ul className="quadrant-task-list">
                  {quadrantTasks.map((task) => {
                    const linkedGoal = task.goalId
                      ? goalById.get(task.goalId)
                      : undefined
                    const taskDone = isTaskCompleted(task, today)
                    const overdue = isTaskOverdue(task, today)

                    return (
                      <li
                        key={task.id}
                        draggable
                        onDragStart={(e) => handleDragStart(e, task.id)}
                        onDragEnd={() => {
                          setDraggedTaskId(null)
                          setDragOverQuadrant(null)
                        }}
                        className={`matrix-task-card ${taskDone ? 'is-completed' : ''} ${draggedTaskId === task.id ? 'is-dragging' : ''}`}
                      >
                        <div className="matrix-task-row">
                          <button
                            type="button"
                            className={`matrix-checkbox ${taskDone ? 'is-checked' : ''}`}
                            onClick={() => onToggleComplete(task.id)}
                            aria-label={
                              taskDone
                                ? `Mark "${task.title}" as pending`
                                : `Mark "${task.title}" as completed`
                            }
                            aria-pressed={taskDone}
                          >
                            {taskDone && <CheckIcon />}
                          </button>

                          <div className="matrix-task-content">
                            <span className="matrix-task-title">
                              {task.title}
                            </span>

                            <div className="matrix-task-meta">
                              {task.type === 'routine' && (
                                <span className="matrix-goal-pill">
                                  Routine{task.paused ? ' (Paused)' : ''}
                                </span>
                              )}
                              {overdue && (
                                <span className="matrix-overdue-pill">
                                  Overdue
                                </span>
                              )}
                              <span
                                className={`matrix-priority-badge priority-${task.priority}`}
                              >
                                {PRIORITY_LABELS[task.priority]}
                              </span>
                              {task.dueDate && (
                                <span className="matrix-meta-pill">
                                  {formatShortDate(task.dueDate)}
                                </span>
                              )}
                              {linkedGoal && (
                                <span className="matrix-goal-pill">
                                  {linkedGoal}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>

                        <div className="matrix-task-footer">
                          <select
                            className="matrix-move-select"
                            value={quadrant.id}
                            aria-label={`Move "${task.title}" to quadrant`}
                            onChange={(e) =>
                              handleMoveToQuadrant(
                                task.id,
                                e.target.value as
                                  | EisenhowerQuadrant
                                  | 'unassigned',
                              )
                            }
                          >
                            {QUADRANTS.map((q) => (
                              <option key={q.id} value={q.id}>
                                {q.title}
                              </option>
                            ))}
                            <option value="unassigned">Unassign</option>
                          </select>
                        </div>
                      </li>
                    )
                  })}
                </ul>
              )}
            </div>
          )
        })}
      </div>
    </section>
  )
}
