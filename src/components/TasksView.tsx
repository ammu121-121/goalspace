import { useState } from 'react'
import type { Goal } from '../types/goal'
import type { Reminder, ReminderTargetType } from '../types/reminder'
import type {
  Task,
  TaskDraft,
  TaskFilter,
  TaskPriority,
  TaskTypeFilter,
} from '../types/task'
import {
  formatReminderDateTime,
  formatShortDate,
  getTodayDateString,
} from '../utils/date'
import { isTaskCompleted, isTaskOverdue } from '../utils/tasks'
import {
  BellIcon,
  CheckIcon,
  EditIcon,
  PauseIcon,
  PlayIcon,
  PlusIcon,
  RepeatIcon,
  TrashIcon,
} from './Icons'
import { TaskForm } from './TaskForm'
import './TasksView.css'

interface TasksViewProps {
  tasks: Task[]
  goals: Goal[]
  reminders: Reminder[]
  onAddTask: (draft: TaskDraft) => void
  onUpdateTask: (taskId: string, draft: TaskDraft) => void
  onUpdateTaskFields: (taskId: string, patch: Partial<Task>) => void
  onToggleComplete: (taskId: string, dateString?: string) => void
  onDeleteTask: (taskId: string) => void
  onSetReminder: (targetType: ReminderTargetType, targetId: string) => void
}

const FILTER_OPTIONS: { id: TaskFilter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'pending', label: 'Pending' },
  { id: 'completed', label: 'Completed' },
]

const TYPE_OPTIONS: { id: TaskTypeFilter; label: string }[] = [
  { id: 'all', label: 'All types' },
  { id: 'routine', label: 'Daily Routines' },
  { id: 'specific-day', label: 'Specific Day' },
]

const PRIORITY_LABELS: Record<TaskPriority, string> = {
  high: 'High',
  medium: 'Medium',
  low: 'Low',
}

export function TasksView({
  tasks,
  goals,
  reminders,
  onAddTask,
  onUpdateTask,
  onUpdateTaskFields,
  onToggleComplete,
  onDeleteTask,
  onSetReminder,
}: TasksViewProps) {
  const [filter, setFilter] = useState<TaskFilter>('all')
  const [typeFilter, setTypeFilter] = useState<TaskTypeFilter>('all')
  const [isAdding, setIsAdding] = useState(false)
  const [editingTaskId, setEditingTaskId] = useState<string | null>(null)

  const today = getTodayDateString()
  const goalNameById = new Map(goals.map((g) => [g.id, g.title]))

  const tasksMatchingType = tasks.filter((task) => {
    if (typeFilter === 'all') return true
    return task.type === typeFilter
  })

  const pendingCount = tasksMatchingType.filter(
    (task) => !isTaskCompleted(task, today),
  ).length
  const completedCount = tasksMatchingType.length - pendingCount

  const counts: Record<TaskFilter, number> = {
    all: tasksMatchingType.length,
    pending: pendingCount,
    completed: completedCount,
  }

  const filteredTasks = tasksMatchingType.filter((task) => {
    const done = isTaskCompleted(task, today)
    if (filter === 'pending') return !done
    if (filter === 'completed') return done
    return true
  })

  const routineTasks = filteredTasks.filter((t) => t.type === 'routine')
  const specificDayTasks = filteredTasks.filter(
    (t) => t.type === 'specific-day',
  )

  const todaySpecificTasks = specificDayTasks.filter(
    (t) => t.dueDate === today,
  )
  const overdueSpecificTasks = specificDayTasks
    .filter((t) => isTaskOverdue(t, today))
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
  const upcomingSpecificTasks = specificDayTasks
    .filter((t) => Boolean(t.dueDate) && t.dueDate > today)
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
  const pastCompletedSpecificTasks = specificDayTasks
    .filter(
      (t) => Boolean(t.dueDate) && t.dueDate < today && isTaskCompleted(t, today),
    )
    .sort((a, b) => b.dueDate.localeCompare(a.dueDate))
  const unscheduledSpecificTasks = specificDayTasks.filter((t) => !t.dueDate)

  const editingTask =
    editingTaskId !== null
      ? tasks.find((task) => task.id === editingTaskId) ?? null
      : null

  const handleAddTask = (draft: TaskDraft) => {
    onAddTask(draft)
    setIsAdding(false)
  }

  const handleUpdateTask = (draft: TaskDraft) => {
    if (!editingTaskId) return
    onUpdateTask(editingTaskId, draft)
    setEditingTaskId(null)
  }

  const handleDeleteTask = (taskId: string) => {
    onDeleteTask(taskId)
    if (editingTaskId === taskId) {
      setEditingTaskId(null)
    }
  }

  const handleOpenAdd = () => {
    setEditingTaskId(null)
    setIsAdding(true)
  }

  const handleOpenEdit = (taskId: string) => {
    setIsAdding(false)
    setEditingTaskId(taskId)
  }

  const renderTaskCard = (task: Task) => {
    const linkedGoalTitle = task.goalId
      ? goalNameById.get(task.goalId)
      : undefined
    const taskReminder = reminders.find(
      (r) =>
        r.targetType === 'task' &&
        r.targetId === task.id &&
        r.enabled &&
        !r.completed,
    )
    const isRoutine = task.type === 'routine'
    const isPaused = isRoutine && Boolean(task.paused)
    const taskDone = isTaskCompleted(task, today)
    const overdue = isTaskOverdue(task, today)

    return (
      <li
        key={task.id}
        className={`task-card ${taskDone ? 'is-completed' : ''} ${isPaused ? 'is-paused' : ''} ${overdue ? 'is-overdue' : ''}`}
      >
        <button
          type="button"
          className={`task-checkbox ${taskDone ? 'is-checked' : ''}`}
          onClick={() =>
            onToggleComplete(
              task.id,
              isRoutine ? today : task.dueDate || today,
            )
          }
          disabled={isPaused}
          aria-label={
            isPaused
              ? `"${task.title}" is paused`
              : taskDone
                ? `Mark "${task.title}" as pending`
                : `Mark "${task.title}" as completed`
          }
          aria-pressed={taskDone}
        >
          {taskDone && <CheckIcon />}
        </button>

        <div className="task-body">
          <div className="task-top-row">
            <span className="task-title">{task.title}</span>
            <div className="task-badges">
              {isRoutine ? (
                <span className="routine-badge">
                  <RepeatIcon size={11} />
                  <span>Daily Routine</span>
                </span>
              ) : (
                <span className="type-badge">Specific Day</span>
              )}

              {isPaused && <span className="paused-badge">Paused</span>}

              {overdue && <span className="overdue-badge">Overdue</span>}

              <span className={`priority-badge priority-${task.priority}`}>
                {PRIORITY_LABELS[task.priority]}
              </span>

              {!isRoutine && task.dueDate && (
                <span className="due-badge">
                  {task.dueDate === today
                    ? 'Today'
                    : formatShortDate(task.dueDate)}
                </span>
              )}

              {isRoutine && task.completedDates.length > 0 && (
                <span className="due-badge">
                  {task.completedDates.length}{' '}
                  {task.completedDates.length === 1 ? 'day' : 'days'} logged
                </span>
              )}

              {linkedGoalTitle && (
                <span className="goal-link-badge">{linkedGoalTitle}</span>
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
            <p className="task-description">{task.description}</p>
          )}
        </div>

        <div className="task-actions">
          {overdue && (
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => onUpdateTaskFields(task.id, { dueDate: today })}
            >
              Move to today
            </button>
          )}
          {isRoutine && (
            <button
              type="button"
              className="icon-action-btn"
              onClick={() =>
                onUpdateTaskFields(task.id, { paused: !task.paused })
              }
              aria-label={
                isPaused
                  ? `Resume routine "${task.title}"`
                  : `Pause routine "${task.title}"`
              }
              title={isPaused ? 'Resume routine' : 'Pause routine'}
            >
              {isPaused ? <PlayIcon size={14} /> : <PauseIcon size={14} />}
            </button>
          )}
          <button
            type="button"
            className="icon-action-btn"
            onClick={() => onSetReminder('task', task.id)}
            aria-label={`Set reminder for "${task.title}"`}
            title="Set reminder"
          >
            <BellIcon />
          </button>
          <button
            type="button"
            className="icon-action-btn"
            onClick={() => handleOpenEdit(task.id)}
            aria-label={`Edit "${task.title}"`}
          >
            <EditIcon />
          </button>
          <button
            type="button"
            className="icon-action-btn is-danger"
            onClick={() => handleDeleteTask(task.id)}
            aria-label={`Delete "${task.title}"`}
          >
            <TrashIcon />
          </button>
        </div>
      </li>
    )
  }

  return (
    <section aria-labelledby="tasks-heading" className="tasks-section">
      <div className="tasks-header">
        <div className="page-header tasks-page-header">
          <h2 id="tasks-heading" className="page-title">
            Tasks
          </h2>
          <p className="page-description">
            Manage daily routines and date-specific tasks independently.
          </p>
        </div>

        {!isAdding && !editingTask && (
          <button
            type="button"
            className="btn btn-primary"
            onClick={handleOpenAdd}
          >
            <PlusIcon />
            <span>Add task</span>
          </button>
        )}
      </div>

      {isAdding && (
        <TaskForm
          goals={goals}
          formTitle="New task"
          submitLabel="Add task"
          onSubmit={handleAddTask}
          onCancel={() => setIsAdding(false)}
        />
      )}

      {editingTask && (
        <TaskForm
          key={editingTask.id}
          goals={goals}
          formTitle="Edit task"
          submitLabel="Save changes"
          initialValues={{
            type: editingTask.type,
            title: editingTask.title,
            description: editingTask.description,
            dueDate: editingTask.dueDate,
            startDate: editingTask.startDate,
            paused: editingTask.paused,
            priority: editingTask.priority,
            goalId: editingTask.goalId,
          }}
          onSubmit={handleUpdateTask}
          onCancel={() => setEditingTaskId(null)}
        />
      )}

      <div className="tasks-toolbar">
        <div
          className="filter-group"
          role="tablist"
          aria-label="Filter tasks by status"
        >
          {FILTER_OPTIONS.map((option) => {
            const isActive = filter === option.id
            return (
              <button
                key={option.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                className={`filter-tab ${isActive ? 'is-active' : ''}`}
                onClick={() => setFilter(option.id)}
              >
                <span>{option.label}</span>
                <span className="filter-count">{counts[option.id]}</span>
              </button>
            )
          })}
        </div>

        <div
          className="filter-group"
          role="tablist"
          aria-label="Filter tasks by type"
        >
          {TYPE_OPTIONS.map((option) => {
            const isActive = typeFilter === option.id
            return (
              <button
                key={option.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                className={`filter-tab ${isActive ? 'is-active' : ''}`}
                onClick={() => setTypeFilter(option.id)}
              >
                <span>{option.label}</span>
              </button>
            )
          })}
        </div>
      </div>

      {filteredTasks.length === 0 ? (
        <div className="tasks-empty">
          <p className="tasks-empty-title">
            {tasks.length === 0
              ? 'No tasks yet'
              : 'No tasks match your filters'}
          </p>
          <p className="tasks-empty-hint">
            {tasks.length === 0
              ? 'Create a Daily Routine or a Specific Day task to get started.'
              : 'Switch filters or add a new task above.'}
          </p>
        </div>
      ) : (
        <div className="task-groups">
          {(typeFilter === 'all' || typeFilter === 'routine') &&
            routineTasks.length > 0 && (
              <div className="task-group">
                <div className="task-group-header">
                  <h3 className="task-group-title">
                    Daily Routines ({routineTasks.length})
                  </h3>
                  <span className="task-group-subtitle">
                    Repeats daily · Showing today&apos;s completion
                  </span>
                </div>
                <ul className="task-list">
                  {routineTasks.map(renderTaskCard)}
                </ul>
              </div>
            )}

          {(typeFilter === 'all' || typeFilter === 'specific-day') &&
            todaySpecificTasks.length > 0 && (
              <div className="task-group">
                <div className="task-group-header">
                  <h3 className="task-group-title">
                    Today&apos;s Specific Day Tasks ({todaySpecificTasks.length})
                  </h3>
                  <span className="task-group-subtitle">
                    Scheduled for {formatShortDate(today)}
                  </span>
                </div>
                <ul className="task-list">
                  {todaySpecificTasks.map(renderTaskCard)}
                </ul>
              </div>
            )}

          {(typeFilter === 'all' || typeFilter === 'specific-day') &&
            overdueSpecificTasks.length > 0 && (
              <div className="task-group">
                <div className="task-group-header">
                  <h3 className="task-group-title is-overdue-heading">
                    Overdue ({overdueSpecificTasks.length})
                  </h3>
                  <span className="task-group-subtitle">
                    Incomplete tasks from previous dates
                  </span>
                </div>
                <ul className="task-list">
                  {overdueSpecificTasks.map(renderTaskCard)}
                </ul>
              </div>
            )}

          {(typeFilter === 'all' || typeFilter === 'specific-day') &&
            upcomingSpecificTasks.length > 0 && (
              <div className="task-group">
                <div className="task-group-header">
                  <h3 className="task-group-title">
                    Upcoming ({upcomingSpecificTasks.length})
                  </h3>
                  <span className="task-group-subtitle">
                    Scheduled for future dates
                  </span>
                </div>
                <ul className="task-list">
                  {upcomingSpecificTasks.map(renderTaskCard)}
                </ul>
              </div>
            )}

          {(typeFilter === 'all' || typeFilter === 'specific-day') &&
            pastCompletedSpecificTasks.length > 0 && (
              <div className="task-group">
                <div className="task-group-header">
                  <h3 className="task-group-title">
                    Past Completed ({pastCompletedSpecificTasks.length})
                  </h3>
                  <span className="task-group-subtitle">
                    Completed on previous dates
                  </span>
                </div>
                <ul className="task-list">
                  {pastCompletedSpecificTasks.map(renderTaskCard)}
                </ul>
              </div>
            )}

          {(typeFilter === 'all' || typeFilter === 'specific-day') &&
            unscheduledSpecificTasks.length > 0 && (
              <div className="task-group">
                <div className="task-group-header">
                  <h3 className="task-group-title">
                    Unscheduled ({unscheduledSpecificTasks.length})
                  </h3>
                  <span className="task-group-subtitle">
                    Assign a date by editing
                  </span>
                </div>
                <ul className="task-list">
                  {unscheduledSpecificTasks.map(renderTaskCard)}
                </ul>
              </div>
            )}
        </div>
      )}
    </section>
  )
}
