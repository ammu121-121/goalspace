import { useState, type FormEvent } from 'react'
import type {
  GrowthEntry,
  GrowthEntryDraft,
  Habit,
  HabitDraft,
  HabitFilter,
} from '../types/habit'
import { formatShortDate, getTodayDateString } from '../utils/date'
import {
  formatHabitSchedule,
  getHabitStats,
  getRecentDates,
  isHabitScheduledOnDate,
} from '../utils/habits'
import { HabitForm } from './HabitForm'
import { CheckIcon, EditIcon, PlusIcon, SparkleIcon, TrashIcon } from './Icons'
import './HabitsView.css'

interface HabitsViewProps {
  habits: Habit[]
  growthEntries: GrowthEntry[]
  onAddHabit: (draft: HabitDraft) => void
  onUpdateHabit: (habitId: string, draft: HabitDraft) => void
  onDeleteHabit: (habitId: string) => void
  onToggleHabitDate: (habitId: string, dateString: string) => void
  onAddGrowthEntry: (draft: GrowthEntryDraft) => void
  onUpdateGrowthEntry: (entryId: string, draft: GrowthEntryDraft) => void
  onDeleteGrowthEntry: (entryId: string) => void
}

const FILTER_OPTIONS: { id: HabitFilter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'due-today', label: 'Due today' },
  { id: 'completed-today', label: 'Completed today' },
]

function formatDayShortLabel(dateString: string): string {
  const [year, month, day] = dateString.split('-').map(Number)
  if (!year || !month || !day) return dateString
  const date = new Date(year, month - 1, day)
  return date.toLocaleDateString(undefined, { weekday: 'narrow' })
}

export function HabitsView({
  habits,
  growthEntries,
  onAddHabit,
  onUpdateHabit,
  onDeleteHabit,
  onToggleHabitDate,
  onAddGrowthEntry,
  onUpdateGrowthEntry,
  onDeleteGrowthEntry,
}: HabitsViewProps) {
  const today = getTodayDateString()
  const recentDates = getRecentDates(14, today)

  const [filter, setFilter] = useState<HabitFilter>('all')
  const [isAddingHabit, setIsAddingHabit] = useState(false)
  const [editingHabitId, setEditingHabitId] = useState<string | null>(null)

  // Growth timeline form state
  const [isAddingGrowth, setIsAddingGrowth] = useState(false)
  const [editingGrowthId, setEditingGrowthId] = useState<string | null>(null)
  const [growthTitle, setGrowthTitle] = useState('')
  const [growthDate, setGrowthDate] = useState(today)
  const [growthCategory, setGrowthCategory] = useState('')
  const [growthNote, setGrowthNote] = useState('')
  const [growthError, setGrowthError] = useState('')

  const dueTodayCount = habits.filter((h) =>
    isHabitScheduledOnDate(h, today),
  ).length
  const completedTodayCount = habits.filter((h) =>
    h.completedDates.includes(today),
  ).length

  const counts: Record<HabitFilter, number> = {
    all: habits.length,
    'due-today': dueTodayCount,
    'completed-today': completedTodayCount,
  }

  const filteredHabits = habits.filter((habit) => {
    if (filter === 'due-today') return isHabitScheduledOnDate(habit, today)
    if (filter === 'completed-today') return habit.completedDates.includes(today)
    return true
  })

  const editingHabit =
    editingHabitId !== null
      ? habits.find((h) => h.id === editingHabitId) ?? null
      : null

  const sortedGrowthEntries = [...growthEntries].sort((a, b) => {
    if (a.date !== b.date) return b.date.localeCompare(a.date)
    return b.createdAt.localeCompare(a.createdAt)
  })

  const handleCreateHabit = (draft: HabitDraft) => {
    onAddHabit(draft)
    setIsAddingHabit(false)
  }

  const handleSaveHabitEdit = (draft: HabitDraft) => {
    if (!editingHabitId) return
    onUpdateHabit(editingHabitId, draft)
    setEditingHabitId(null)
  }

  const handleDeleteHabit = (habitId: string) => {
    onDeleteHabit(habitId)
    if (editingHabitId === habitId) {
      setEditingHabitId(null)
    }
  }

  const resetGrowthForm = () => {
    setIsAddingGrowth(false)
    setEditingGrowthId(null)
    setGrowthTitle('')
    setGrowthDate(today)
    setGrowthCategory('')
    setGrowthNote('')
    setGrowthError('')
  }

  const handleOpenAddGrowth = () => {
    setEditingGrowthId(null)
    setGrowthTitle('')
    setGrowthDate(today)
    setGrowthCategory('')
    setGrowthNote('')
    setGrowthError('')
    setIsAddingGrowth(true)
  }

  const handleStartEditGrowth = (entry: GrowthEntry) => {
    setIsAddingGrowth(false)
    setEditingGrowthId(entry.id)
    setGrowthTitle(entry.title)
    setGrowthDate(entry.date)
    setGrowthCategory(entry.category)
    setGrowthNote(entry.note)
    setGrowthError('')
  }

  const handleSubmitGrowth = (event: FormEvent) => {
    event.preventDefault()
    const trimmedTitle = growthTitle.trim()
    if (!trimmedTitle) {
      setGrowthError('Please enter an achievement title.')
      return
    }
    const draft: GrowthEntryDraft = {
      title: trimmedTitle,
      date: growthDate || today,
      category: growthCategory.trim(),
      note: growthNote.trim(),
    }

    if (editingGrowthId) {
      onUpdateGrowthEntry(editingGrowthId, draft)
    } else {
      onAddGrowthEntry(draft)
    }
    resetGrowthForm()
  }

  return (
    <div className="habits-page">
      {/* Habit Tracker Section */}
      <section aria-labelledby="habits-heading" className="habits-section">
        <div className="habits-header">
          <div className="page-header habits-page-header">
            <h2 id="habits-heading" className="page-title">
              Habits
            </h2>
            <p className="page-description">
              Build daily or weekly routines and track streaks and consistency.
            </p>
          </div>

          {!isAddingHabit && !editingHabit && (
            <button
              type="button"
              className="habit-btn habit-btn-primary"
              onClick={() => {
                setEditingHabitId(null)
                setIsAddingHabit(true)
              }}
            >
              <PlusIcon />
              <span>Add habit</span>
            </button>
          )}
        </div>

        {isAddingHabit && (
          <HabitForm
            formTitle="New habit"
            submitLabel="Create habit"
            onSubmit={handleCreateHabit}
            onCancel={() => setIsAddingHabit(false)}
          />
        )}

        {editingHabit && (
          <HabitForm
            key={editingHabit.id}
            formTitle="Edit habit"
            submitLabel="Save changes"
            initialValues={{
              name: editingHabit.name,
              description: editingHabit.description,
              scheduleType: editingHabit.scheduleType,
              daysOfWeek: editingHabit.daysOfWeek,
            }}
            onSubmit={handleSaveHabitEdit}
            onCancel={() => setEditingHabitId(null)}
          />
        )}

        <div className="habits-toolbar">
          <div
            className="habit-filter-group"
            role="tablist"
            aria-label="Filter habits"
          >
            {FILTER_OPTIONS.map((option) => {
              const isActive = filter === option.id
              return (
                <button
                  key={option.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  className={`habit-filter-tab ${isActive ? 'is-active' : ''}`}
                  onClick={() => setFilter(option.id)}
                >
                  <span>{option.label}</span>
                  <span className="habit-filter-count">
                    {counts[option.id]}
                  </span>
                </button>
              )
            })}
          </div>
        </div>

        {filteredHabits.length === 0 ? (
          <div className="habits-empty">
            <p className="habits-empty-title">
              {habits.length === 0
                ? 'No habits tracked yet'
                : 'No habits match this filter'}
            </p>
            <p className="habits-empty-hint">
              {habits.length === 0
                ? 'Create a daily or weekly habit to begin building streaks.'
                : 'Switch filters or add a new habit above.'}
            </p>
          </div>
        ) : (
          <ul className="habit-list">
            {filteredHabits.map((habit) => {
              const stats = getHabitStats(habit, today)
              const completedSet = new Set(habit.completedDates)

              return (
                <li
                  key={habit.id}
                  className={`habit-card ${stats.completedToday ? 'is-done-today' : ''}`}
                >
                  <div className="habit-card-top">
                    <button
                      type="button"
                      className={`habit-check-btn ${stats.completedToday ? 'is-checked' : ''}`}
                      onClick={() => onToggleHabitDate(habit.id, today)}
                      aria-label={
                        stats.completedToday
                          ? `Mark "${habit.name}" not completed today`
                          : `Mark "${habit.name}" completed today`
                      }
                      aria-pressed={stats.completedToday}
                    >
                      {stats.completedToday && <CheckIcon />}
                    </button>

                    <div className="habit-info">
                      <div className="habit-title-row">
                        <h3 className="habit-title">{habit.name}</h3>
                        <span className="habit-schedule-badge">
                          {formatHabitSchedule(habit)}
                        </span>
                        {!stats.scheduledToday && (
                          <span className="habit-rest-badge">Rest day</span>
                        )}
                      </div>

                      {habit.description && (
                        <p className="habit-description">{habit.description}</p>
                      )}
                    </div>

                    <div className="habit-actions">
                      <button
                        type="button"
                        className="habit-icon-btn"
                        onClick={() => {
                          setIsAddingHabit(false)
                          setEditingHabitId(habit.id)
                        }}
                        aria-label={`Edit "${habit.name}"`}
                      >
                        <EditIcon />
                      </button>
                      <button
                        type="button"
                        className="habit-icon-btn is-danger"
                        onClick={() => handleDeleteHabit(habit.id)}
                        aria-label={`Delete "${habit.name}"`}
                      >
                        <TrashIcon />
                      </button>
                    </div>
                  </div>

                  {/* Stats Row */}
                  <div className="habit-stats-row">
                    <div className="habit-stat-pill">
                      <span className="habit-stat-label">Streak</span>
                      <span className="habit-stat-value">
                        {stats.currentStreak}{' '}
                        {stats.currentStreak === 1 ? 'day' : 'days'}
                      </span>
                    </div>
                    <div className="habit-stat-pill">
                      <span className="habit-stat-label">Best</span>
                      <span className="habit-stat-value">
                        {stats.bestStreak}{' '}
                        {stats.bestStreak === 1 ? 'day' : 'days'}
                      </span>
                    </div>
                    <div className="habit-stat-pill">
                      <span className="habit-stat-label">Consistency</span>
                      <span className="habit-stat-value">
                        {stats.consistencyPercent}%
                      </span>
                    </div>
                    <div className="habit-stat-pill">
                      <span className="habit-stat-label">Total</span>
                      <span className="habit-stat-value">
                        {stats.totalCompletions}
                      </span>
                    </div>
                  </div>

                  {/* 14-day interactive completion history */}
                  <div className="habit-history-strip">
                    <span className="habit-history-label">Last 14 days</span>
                    <div className="habit-history-cells">
                      {recentDates.map((dateStr) => {
                        const isCompleted = completedSet.has(dateStr)
                        const isScheduled = isHabitScheduledOnDate(
                          habit,
                          dateStr,
                        )
                        const isToday = dateStr === today

                        return (
                          <button
                            key={dateStr}
                            type="button"
                            className={`history-cell ${isCompleted ? 'is-completed' : isScheduled ? 'is-scheduled' : 'is-rest'} ${isToday ? 'is-today' : ''}`}
                            onClick={() => onToggleHabitDate(habit.id, dateStr)}
                            title={`${formatShortDate(dateStr)}${isCompleted ? ' · Completed' : isScheduled ? ' · Scheduled' : ' · Rest day'}`}
                            aria-label={`${habit.name} on ${formatShortDate(dateStr)}: ${isCompleted ? 'completed' : 'not completed'}`}
                            aria-pressed={isCompleted}
                          >
                            <span className="history-cell-day">
                              {formatDayShortLabel(dateStr)}
                            </span>
                          </button>
                        )
                      })}
                    </div>
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </section>

      {/* Personal Growth Timeline Section */}
      <section aria-labelledby="growth-heading" className="growth-section">
        <div className="growth-card">
          <div className="growth-header">
            <div>
              <div className="growth-title-row">
                <SparkleIcon size={17} />
                <h2 id="growth-heading" className="growth-title">
                  Personal Growth Timeline
                </h2>
              </div>
              <p className="growth-subtitle">
                Record milestones, breakthroughs, and proud achievements over
                time.
              </p>
            </div>

            {!isAddingGrowth && !editingGrowthId && (
              <button
                type="button"
                className="habit-btn habit-btn-secondary"
                onClick={handleOpenAddGrowth}
              >
                <PlusIcon />
                <span>Log achievement</span>
              </button>
            )}
          </div>

          {(isAddingGrowth || editingGrowthId) && (
            <form
              className="growth-form"
              onSubmit={handleSubmitGrowth}
              noValidate
            >
              <div className="growth-form-grid">
                <div className="habit-field growth-field-title">
                  <label htmlFor="growth-title" className="habit-label">
                    Achievement
                  </label>
                  <input
                    id="growth-title"
                    type="text"
                    className="habit-input"
                    placeholder="e.g., Completed 30-day reading streak"
                    value={growthTitle}
                    onChange={(e) => {
                      setGrowthTitle(e.target.value)
                      if (growthError) setGrowthError('')
                    }}
                    autoFocus
                    required
                  />
                </div>

                <div className="habit-field">
                  <label htmlFor="growth-date" className="habit-label">
                    Date
                  </label>
                  <input
                    id="growth-date"
                    type="date"
                    className="habit-input"
                    value={growthDate}
                    onChange={(e) => setGrowthDate(e.target.value)}
                  />
                </div>

                <div className="habit-field">
                  <label htmlFor="growth-category" className="habit-label">
                    Category (optional)
                  </label>
                  <input
                    id="growth-category"
                    type="text"
                    className="habit-input"
                    placeholder="e.g., Health, Career"
                    value={growthCategory}
                    onChange={(e) => setGrowthCategory(e.target.value)}
                  />
                </div>

                <div className="habit-field growth-field-full">
                  <label htmlFor="growth-note" className="habit-label">
                    Reflection (optional)
                  </label>
                  <input
                    id="growth-note"
                    type="text"
                    className="habit-input"
                    placeholder="What helped you achieve this?"
                    value={growthNote}
                    onChange={(e) => setGrowthNote(e.target.value)}
                  />
                </div>
              </div>

              {growthError && <p className="habit-error">{growthError}</p>}

              <div className="habit-form-actions">
                <button
                  type="button"
                  className="habit-btn habit-btn-secondary"
                  onClick={resetGrowthForm}
                >
                  Cancel
                </button>
                <button type="submit" className="habit-btn habit-btn-primary">
                  {editingGrowthId ? 'Save changes' : 'Add to timeline'}
                </button>
              </div>
            </form>
          )}

          {sortedGrowthEntries.length === 0 ? (
            <p className="growth-empty">
              No achievements logged yet. Capture your personal wins here as
              you grow.
            </p>
          ) : (
            <ol className="growth-timeline">
              {sortedGrowthEntries.map((entry) => (
                <li key={entry.id} className="growth-item">
                  <span className="growth-dot" aria-hidden="true" />
                  <div className="growth-item-body">
                    <div className="growth-item-top">
                      <div className="growth-item-meta">
                        <span className="growth-date">
                          {formatShortDate(entry.date)}
                        </span>
                        {entry.category && (
                          <span className="growth-category-badge">
                            {entry.category}
                          </span>
                        )}
                      </div>
                      <div className="habit-actions">
                        <button
                          type="button"
                          className="habit-icon-btn habit-icon-btn-sm"
                          onClick={() => handleStartEditGrowth(entry)}
                          aria-label={`Edit "${entry.title}"`}
                        >
                          <EditIcon size={13} />
                        </button>
                        <button
                          type="button"
                          className="habit-icon-btn habit-icon-btn-sm is-danger"
                          onClick={() => {
                            onDeleteGrowthEntry(entry.id)
                            if (editingGrowthId === entry.id) {
                              resetGrowthForm()
                            }
                          }}
                          aria-label={`Delete "${entry.title}"`}
                        >
                          <TrashIcon size={13} />
                        </button>
                      </div>
                    </div>

                    <h3 className="growth-item-title">{entry.title}</h3>
                    {entry.note && (
                      <p className="growth-item-note">{entry.note}</p>
                    )}
                  </div>
                </li>
              ))}
            </ol>
          )}
        </div>
      </section>
    </div>
  )
}
