import { useState, type Dispatch, type FormEvent, type SetStateAction } from 'react'
import type {
  Goal,
  GoalDraft,
  GoalStatus,
  GoalStatusFilter,
  Milestone,
} from '../types/goal'
import type { Reminder, ReminderTargetType } from '../types/reminder'
import type { Task } from '../types/task'
import {
  formatReminderDateTime,
  formatShortDate,
  getTodayDateString,
} from '../utils/date'
import {
  getGoalLinkedTasks,
  getGoalMilestoneProgress,
  getGoalTaskProgress,
} from '../utils/goals'
import { isTaskCompleted, isTaskOverdue } from '../utils/tasks'
import { GoalForm } from './GoalForm'
import { BellIcon, CheckIcon, EditIcon, PlusIcon, TrashIcon } from './Icons'
import './GoalsView.css'

const STATUS_FILTERS: { id: GoalStatusFilter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'active', label: 'Active' },
  { id: 'completed', label: 'Completed' },
  { id: 'paused', label: 'Paused' },
]

const STATUS_LABELS: Record<GoalStatus, string> = {
  active: 'Active',
  completed: 'Completed',
  paused: 'Paused',
}

interface GoalCardProps {
  goal: Goal
  linkedTasks: Task[]
  today: string
  activeReminder?: Reminder
  onEdit: (goalId: string) => void
  onDelete: (goalId: string) => void
  onSetReminder: (targetType: ReminderTargetType, targetId: string) => void
  onStatusChange: (goalId: string, status: GoalStatus) => void
  onAddMilestone: (goalId: string, title: string) => void
  onEditMilestone: (goalId: string, milestoneId: string, title: string) => void
  onToggleMilestone: (goalId: string, milestoneId: string) => void
  onDeleteMilestone: (goalId: string, milestoneId: string) => void
  onToggleTaskComplete: (taskId: string, dateString?: string) => void
  onUnlinkTask: (taskId: string) => void
}

function GoalCard({
  goal,
  linkedTasks,
  today,
  activeReminder,
  onEdit,
  onDelete,
  onSetReminder,
  onStatusChange,
  onAddMilestone,
  onEditMilestone,
  onToggleMilestone,
  onDeleteMilestone,
  onToggleTaskComplete,
  onUnlinkTask,
}: GoalCardProps) {
  const [newMilestoneTitle, setNewMilestoneTitle] = useState('')
  const [editingMilestoneId, setEditingMilestoneId] = useState<string | null>(
    null,
  )
  const [editingMilestoneTitle, setEditingMilestoneTitle] = useState('')

  const milestoneStats = getGoalMilestoneProgress(goal)
  const taskStats = getGoalTaskProgress(goal.id, linkedTasks, today)
  const sortedLinkedTasks = [...linkedTasks].sort((a, b) => {
    const aPaused = a.type === 'routine' && Boolean(a.paused)
    const bPaused = b.type === 'routine' && Boolean(b.paused)
    if (aPaused !== bPaused) return aPaused ? 1 : -1
    const aDone = isTaskCompleted(a, today)
    const bDone = isTaskCompleted(b, today)
    if (aDone !== bDone) return aDone ? 1 : -1
    return a.createdAt.localeCompare(b.createdAt)
  })

  const handleAddSubmit = (event: FormEvent) => {
    event.preventDefault()
    const trimmed = newMilestoneTitle.trim()
    if (!trimmed) return
    onAddMilestone(goal.id, trimmed)
    setNewMilestoneTitle('')
  }

  const startEditingMilestone = (milestone: Milestone) => {
    setEditingMilestoneId(milestone.id)
    setEditingMilestoneTitle(milestone.title)
  }

  const handleSaveMilestoneEdit = (event: FormEvent, milestoneId: string) => {
    event.preventDefault()
    const trimmed = editingMilestoneTitle.trim()
    if (!trimmed) return
    onEditMilestone(goal.id, milestoneId, trimmed)
    setEditingMilestoneId(null)
    setEditingMilestoneTitle('')
  }

  return (
    <li className={`goal-card status-card-${goal.status}`}>
      <div className="goal-card-header">
        <div className="goal-heading-group">
          <div className="goal-title-row">
            <h3 className="goal-title">{goal.title}</h3>
            <span className={`goal-status-badge status-${goal.status}`}>
              {STATUS_LABELS[goal.status]}
            </span>
          </div>

          {(goal.category || goal.targetDate || activeReminder) && (
            <div className="goal-meta-row">
              {goal.category && (
                <span className="goal-meta-badge">{goal.category}</span>
              )}
              {goal.targetDate && (
                <span className="goal-meta-badge">
                  Target {formatShortDate(goal.targetDate)}
                </span>
              )}
              {activeReminder && (
                <span className="reminder-inline-badge">
                  <BellIcon size={12} />
                  <span>
                    {formatReminderDateTime(
                      activeReminder.date,
                      activeReminder.time,
                    )}
                  </span>
                </span>
              )}
            </div>
          )}
        </div>

        <div className="goal-card-actions">
          <select
            aria-label={`Status for "${goal.title}"`}
            className="goal-status-select"
            value={goal.status}
            onChange={(e) =>
              onStatusChange(goal.id, e.target.value as GoalStatus)
            }
          >
            <option value="active">Active</option>
            <option value="completed">Completed</option>
            <option value="paused">Paused</option>
          </select>
          <button
            type="button"
            className="goal-icon-btn"
            onClick={() => onSetReminder('goal', goal.id)}
            aria-label={`Set reminder for "${goal.title}"`}
            title="Set reminder"
          >
            <BellIcon />
          </button>
          <button
            type="button"
            className="goal-icon-btn"
            onClick={() => onEdit(goal.id)}
            aria-label={`Edit "${goal.title}"`}
          >
            <EditIcon />
          </button>
          <button
            type="button"
            className="goal-icon-btn is-danger"
            onClick={() => onDelete(goal.id)}
            aria-label={`Delete "${goal.title}"`}
          >
            <TrashIcon />
          </button>
        </div>
      </div>

      {goal.description && (
        <p className="goal-description">{goal.description}</p>
      )}

      <div className="goal-progress-group">
        <div className="goal-progress-block">
          <div className="goal-progress-header">
            <span className="goal-progress-label">
              {milestoneStats.total === 0
                ? 'Milestones (manual): none yet'
                : `Milestones (manual): ${milestoneStats.completed} of ${milestoneStats.total}`}
            </span>
            <span className="goal-progress-percent">
              {milestoneStats.percent}%
            </span>
          </div>
          <div
            className="goal-progress-track"
            role="progressbar"
            aria-valuenow={milestoneStats.percent}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label={`${goal.title} milestone progress`}
          >
            <div
              className="goal-progress-fill"
              style={{ width: `${milestoneStats.percent}%` }}
            />
          </div>
        </div>

        <div className="goal-progress-block">
          <div className="goal-progress-header">
            <span className="goal-progress-label">
              {taskStats.total === 0
                ? 'Linked tasks: none active'
                : `Linked tasks: ${taskStats.completed} of ${taskStats.total}`}
            </span>
            <span className="goal-progress-percent">{taskStats.percent}%</span>
          </div>
          <div
            className="goal-progress-track"
            role="progressbar"
            aria-valuenow={taskStats.percent}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label={`${goal.title} linked tasks progress`}
          >
            <div
              className="goal-progress-fill is-tasks"
              style={{ width: `${taskStats.percent}%` }}
            />
          </div>
        </div>
      </div>

      <div className="milestones-block">
        {goal.milestones.length > 0 && (
          <ul className="milestone-list">
            {goal.milestones.map((milestone) => {
              const isEditing = editingMilestoneId === milestone.id

              return (
                <li
                  key={milestone.id}
                  className={`milestone-item ${milestone.completed ? 'is-completed' : ''}`}
                >
                  {isEditing ? (
                    <form
                      className="milestone-edit-form"
                      onSubmit={(e) => handleSaveMilestoneEdit(e, milestone.id)}
                    >
                      <input
                        type="text"
                        className="goal-input milestone-edit-input"
                        value={editingMilestoneTitle}
                        onChange={(e) =>
                          setEditingMilestoneTitle(e.target.value)
                        }
                        aria-label="Edit milestone title"
                        autoFocus
                      />
                      <button
                        type="submit"
                        className="goal-btn goal-btn-primary goal-btn-sm"
                      >
                        Save
                      </button>
                      <button
                        type="button"
                        className="goal-btn goal-btn-secondary goal-btn-sm"
                        onClick={() => setEditingMilestoneId(null)}
                      >
                        Cancel
                      </button>
                    </form>
                  ) : (
                    <>
                      <button
                        type="button"
                        className={`milestone-checkbox ${milestone.completed ? 'is-checked' : ''}`}
                        onClick={() => onToggleMilestone(goal.id, milestone.id)}
                        aria-label={
                          milestone.completed
                            ? `Mark milestone "${milestone.title}" as pending`
                            : `Mark milestone "${milestone.title}" as completed`
                        }
                        aria-pressed={milestone.completed}
                      >
                        {milestone.completed && <CheckIcon size={12} />}
                      </button>
                      <span className="milestone-title">{milestone.title}</span>
                      <div className="milestone-actions">
                        <button
                          type="button"
                          className="goal-icon-btn goal-icon-btn-sm"
                          onClick={() => startEditingMilestone(milestone)}
                          aria-label={`Edit milestone "${milestone.title}"`}
                        >
                          <EditIcon size={13} />
                        </button>
                        <button
                          type="button"
                          className="goal-icon-btn goal-icon-btn-sm is-danger"
                          onClick={() =>
                            onDeleteMilestone(goal.id, milestone.id)
                          }
                          aria-label={`Delete milestone "${milestone.title}"`}
                        >
                          <TrashIcon size={13} />
                        </button>
                      </div>
                    </>
                  )}
                </li>
              )
            })}
          </ul>
        )}

        <form className="milestone-add-form" onSubmit={handleAddSubmit}>
          <input
            type="text"
            className="goal-input milestone-add-input"
            placeholder="Add a milestone..."
            value={newMilestoneTitle}
            onChange={(e) => setNewMilestoneTitle(e.target.value)}
            aria-label={`Add milestone to "${goal.title}"`}
          />
          <button
            type="submit"
            className="goal-btn goal-btn-secondary goal-btn-sm"
          >
            <PlusIcon size={14} />
            <span>Add</span>
          </button>
        </form>
      </div>

      <div className="linked-tasks-block">
        <div className="linked-tasks-header">
          <span className="linked-tasks-title">Linked Tasks</span>
          <span className="linked-tasks-summary">
            {taskStats.total === 0
              ? '0 active'
              : `${taskStats.completed}/${taskStats.total} done`}
          </span>
        </div>

        {sortedLinkedTasks.length === 0 ? (
          <p className="linked-tasks-empty">
            No tasks linked yet. Link tasks in Tasks or Planner to track
            task-based progress here.
          </p>
        ) : (
          <ul className="linked-task-list">
            {sortedLinkedTasks.map((task) => {
              const completed = isTaskCompleted(task, today)
              const overdue = isTaskOverdue(task, today)
              const isPaused = task.type === 'routine' && Boolean(task.paused)
              const toggleDate =
                task.type === 'specific-day' ? task.dueDate || today : today

              return (
                <li
                  key={task.id}
                  className={`linked-task-item ${completed ? 'is-completed' : ''} ${isPaused ? 'is-paused' : ''}`}
                >
                  <button
                    type="button"
                    className={`milestone-checkbox ${completed ? 'is-checked' : ''}`}
                    onClick={() => onToggleTaskComplete(task.id, toggleDate)}
                    aria-label={
                      completed
                        ? `Mark "${task.title}" as incomplete`
                        : `Mark "${task.title}" as completed`
                    }
                    aria-pressed={completed}
                  >
                    {completed && <CheckIcon size={12} />}
                  </button>

                  <div className="linked-task-content">
                    <span className="linked-task-title">{task.title}</span>
                    <div className="linked-task-meta">
                      <span className="linked-task-pill">
                        {task.type === 'routine'
                          ? 'Daily Routine'
                          : task.dueDate
                            ? formatShortDate(task.dueDate)
                            : 'Specific Day'}
                      </span>
                      {overdue && (
                        <span className="linked-task-pill is-overdue">
                          Overdue
                        </span>
                      )}
                      {isPaused && (
                        <span className="linked-task-pill is-paused">
                          Paused
                        </span>
                      )}
                    </div>
                  </div>

                  <button
                    type="button"
                    className="linked-task-unlink-btn"
                    onClick={() => onUnlinkTask(task.id)}
                    aria-label={`Unlink "${task.title}" from "${goal.title}"`}
                    title="Unlink from goal"
                  >
                    Unlink
                  </button>
                </li>
              )
            })}
          </ul>
        )}
      </div>
    </li>
  )
}

interface GoalsViewProps {
  goals: Goal[]
  tasks: Task[]
  reminders: Reminder[]
  setGoals: Dispatch<SetStateAction<Goal[]>>
  onDeleteGoal: (goalId: string) => void
  onSetReminder: (targetType: ReminderTargetType, targetId: string) => void
  onToggleTaskComplete: (taskId: string, dateString?: string) => void
  onUnlinkTask: (taskId: string) => void
}

export function GoalsView({
  goals,
  tasks,
  reminders,
  setGoals,
  onDeleteGoal,
  onSetReminder,
  onToggleTaskComplete,
  onUnlinkTask,
}: GoalsViewProps) {
  const today = getTodayDateString()
  const [statusFilter, setStatusFilter] = useState<GoalStatusFilter>('all')
  const [isAdding, setIsAdding] = useState(false)
  const [editingGoalId, setEditingGoalId] = useState<string | null>(null)

  const counts: Record<GoalStatusFilter, number> = {
    all: goals.length,
    active: goals.filter((g) => g.status === 'active').length,
    completed: goals.filter((g) => g.status === 'completed').length,
    paused: goals.filter((g) => g.status === 'paused').length,
  }

  const filteredGoals = goals.filter((goal) => {
    if (statusFilter === 'all') return true
    return goal.status === statusFilter
  })

  const editingGoal =
    editingGoalId !== null
      ? goals.find((goal) => goal.id === editingGoalId) ?? null
      : null

  const handleAddGoal = (draft: GoalDraft) => {
    const newGoal: Goal = {
      id: crypto.randomUUID(),
      ...draft,
      milestones: [],
      createdAt: new Date().toISOString(),
    }
    setGoals((prev) => [newGoal, ...prev])
    setIsAdding(false)
  }

  const handleUpdateGoal = (draft: GoalDraft) => {
    if (!editingGoalId) return
    setGoals((prev) =>
      prev.map((goal) =>
        goal.id === editingGoalId ? { ...goal, ...draft } : goal,
      ),
    )
    setEditingGoalId(null)
  }

  const handleDeleteGoal = (goalId: string) => {
    onDeleteGoal(goalId)
    if (editingGoalId === goalId) {
      setEditingGoalId(null)
    }
  }

  const handleStatusChange = (goalId: string, status: GoalStatus) => {
    setGoals((prev) =>
      prev.map((goal) => (goal.id === goalId ? { ...goal, status } : goal)),
    )
  }

  const handleAddMilestone = (goalId: string, title: string) => {
    const newMilestone: Milestone = {
      id: crypto.randomUUID(),
      title,
      completed: false,
    }
    setGoals((prev) =>
      prev.map((goal) =>
        goal.id === goalId
          ? { ...goal, milestones: [...goal.milestones, newMilestone] }
          : goal,
      ),
    )
  }

  const handleEditMilestone = (
    goalId: string,
    milestoneId: string,
    title: string,
  ) => {
    setGoals((prev) =>
      prev.map((goal) =>
        goal.id === goalId
          ? {
              ...goal,
              milestones: goal.milestones.map((m) =>
                m.id === milestoneId ? { ...m, title } : m,
              ),
            }
          : goal,
      ),
    )
  }

  const handleToggleMilestone = (goalId: string, milestoneId: string) => {
    setGoals((prev) =>
      prev.map((goal) =>
        goal.id === goalId
          ? {
              ...goal,
              milestones: goal.milestones.map((m) =>
                m.id === milestoneId ? { ...m, completed: !m.completed } : m,
              ),
            }
          : goal,
      ),
    )
  }

  const handleDeleteMilestone = (goalId: string, milestoneId: string) => {
    setGoals((prev) =>
      prev.map((goal) =>
        goal.id === goalId
          ? {
              ...goal,
              milestones: goal.milestones.filter((m) => m.id !== milestoneId),
            }
          : goal,
      ),
    )
  }

  const handleOpenAdd = () => {
    setEditingGoalId(null)
    setIsAdding(true)
  }

  const handleOpenEdit = (goalId: string) => {
    setIsAdding(false)
    setEditingGoalId(goalId)
  }

  return (
    <section aria-labelledby="goals-heading" className="goals-section">
      <div className="goals-header">
        <div className="page-header goals-page-header">
          <h2 id="goals-heading" className="page-title">
            Goals
          </h2>
          <p className="page-description">
            Define long-term milestones and track key outcomes.
          </p>
        </div>

        {!isAdding && !editingGoal && (
          <button
            type="button"
            className="goal-btn goal-btn-primary"
            onClick={handleOpenAdd}
          >
            <PlusIcon />
            <span>Add goal</span>
          </button>
        )}
      </div>

      {isAdding && (
        <GoalForm
          formTitle="New goal"
          submitLabel="Create goal"
          onSubmit={handleAddGoal}
          onCancel={() => setIsAdding(false)}
        />
      )}

      {editingGoal && (
        <GoalForm
          key={editingGoal.id}
          formTitle="Edit goal"
          submitLabel="Save changes"
          initialValues={{
            title: editingGoal.title,
            description: editingGoal.description,
            category: editingGoal.category,
            targetDate: editingGoal.targetDate,
            status: editingGoal.status,
          }}
          onSubmit={handleUpdateGoal}
          onCancel={() => setEditingGoalId(null)}
        />
      )}

      <div className="goals-toolbar">
        <div
          className="goal-filter-group"
          role="tablist"
          aria-label="Filter goals by status"
        >
          {STATUS_FILTERS.map((option) => {
            const isActive = statusFilter === option.id
            return (
              <button
                key={option.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                className={`goal-filter-tab ${isActive ? 'is-active' : ''}`}
                onClick={() => setStatusFilter(option.id)}
              >
                <span>{option.label}</span>
                <span className="goal-filter-count">{counts[option.id]}</span>
              </button>
            )
          })}
        </div>
      </div>

      {filteredGoals.length === 0 ? (
        <div className="goals-empty">
          <p className="goals-empty-title">
            {goals.length === 0 ? 'No goals yet' : `No ${statusFilter} goals`}
          </p>
          <p className="goals-empty-hint">
            {goals.length === 0
              ? 'Create a goal and break it down into trackable milestones.'
              : 'Switch status filters or create a new goal above.'}
          </p>
        </div>
      ) : (
        <ul className="goal-list">
          {filteredGoals.map((goal) => {
            const activeReminder = reminders.find(
              (r) =>
                r.targetType === 'goal' &&
                r.targetId === goal.id &&
                r.enabled,
            )

            return (
              <GoalCard
                key={goal.id}
                goal={goal}
                linkedTasks={getGoalLinkedTasks(goal.id, tasks)}
                today={today}
                activeReminder={activeReminder}
                onEdit={handleOpenEdit}
                onDelete={handleDeleteGoal}
                onSetReminder={onSetReminder}
                onStatusChange={handleStatusChange}
                onAddMilestone={handleAddMilestone}
                onEditMilestone={handleEditMilestone}
                onToggleMilestone={handleToggleMilestone}
                onDeleteMilestone={handleDeleteMilestone}
                onToggleTaskComplete={onToggleTaskComplete}
                onUnlinkTask={onUnlinkTask}
              />
            )
          })}
        </ul>
      )}
    </section>
  )
}
