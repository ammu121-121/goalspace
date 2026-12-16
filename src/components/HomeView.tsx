import type { Goal } from '../types/goal'
import type { Habit } from '../types/habit'
import type { NavSection } from '../types/navigation'
import type { UserProfile } from '../types/profile'
import type { Task } from '../types/task'
import type {
  Affirmation,
  AffirmationSettings,
  DailyAffirmationSchedule,
} from '../types/vision'
import { formatIntervalLabel, normalizeAffirmationInterval } from '../utils/affirmation'
import { formatShortDate, formatTime, getTodayDateString } from '../utils/date'
import { getGoalMilestoneProgress, getGoalTaskProgress } from '../utils/goals'
import { isHabitScheduledOnDate } from '../utils/habits'
import { calculateActivityStreak } from '../utils/streak'
import {
  getDayTaskProgress,
  isTaskCompleted,
  isTaskCompletedOnDate,
  isTaskOverdue,
  isTaskScheduledOnDate,
} from '../utils/tasks'
import { BellIcon, FlameIcon, SparkleIcon } from './Icons'
import './HomeView.css'

interface HomeViewProps {
  profile: UserProfile
  affirmations: Affirmation[]
  affirmationSettings: AffirmationSettings
  affirmationSchedule: DailyAffirmationSchedule
  tasks: Task[]
  goals: Goal[]
  habits: Habit[]
  onNavigate: (section: NavSection) => void
}

function getWeekdayInitial(dateString: string): string {
  const [year, month, day] = dateString.split('-').map(Number)
  if (!year || !month || !day) return ''
  return new Date(year, month - 1, day).toLocaleDateString(undefined, {
    weekday: 'narrow',
  })
}

export function HomeView({
  profile,
  affirmations,
  affirmationSettings,
  affirmationSchedule,
  tasks,
  goals,
  habits,
  onNavigate,
}: HomeViewProps) {
  const today = getTodayDateString()
  const streak = calculateActivityStreak(tasks, habits, today)

  const affirmationById = new Map(affirmations.map((a) => [a.id, a]))
  const todaysAffirmationSlots =
    affirmationSchedule.date === today
      ? affirmationSchedule.slots
          .map((slot) => {
            const affirmation = affirmationById.get(slot.affirmationId)
            return affirmation && !affirmation.paused
              ? { slot, affirmation }
              : null
          })
          .filter(
            (
              entry,
            ): entry is {
              slot: (typeof affirmationSchedule.slots)[number]
              affirmation: Affirmation
            } => entry !== null,
          )
      : []

  const hasPausedAffirmationsOnly =
    affirmations.length > 0 && affirmations.every((a) => Boolean(a.paused))
  const deliveredAffirmationsToday = todaysAffirmationSlots.filter(
    (entry) => entry.slot.status === 'delivered',
  ).length
  const visibleHomeAffirmationSlots =
    todaysAffirmationSlots.length <= 6
      ? todaysAffirmationSlots
      : [
          ...todaysAffirmationSlots
            .filter((entry) => entry.slot.status === 'pending')
            .slice(0, 4),
          ...todaysAffirmationSlots
            .filter((entry) => entry.slot.status === 'delivered')
            .slice(-2),
        ].sort((a, b) => a.slot.time.localeCompare(b.slot.time))

  const { total: todayTasksTotal, completed: todayDone } = getDayTaskProgress(
    tasks,
    today,
  )
  const todayRoutines = tasks.filter(
    (t) => t.type === 'routine' && isTaskScheduledOnDate(t, today),
  )
  const todayRoutinesDone = todayRoutines.filter((t) =>
    isTaskCompletedOnDate(t, today),
  ).length
  const todayPendingCount = tasks.filter(
    (t) => isTaskScheduledOnDate(t, today) && !isTaskCompleted(t, today),
  ).length
  const overdueTasksCount = tasks.filter((t) =>
    isTaskOverdue(t, today),
  ).length
  const activeGoals = goals.filter((g) => g.status === 'active')
  const activeGoalsCount = activeGoals.length
  const totalActiveLinkedTasks = activeGoals.reduce(
    (sum, goal) => sum + getGoalTaskProgress(goal.id, tasks, today).total,
    0,
  )
  const completedActiveLinkedTasks = activeGoals.reduce(
    (sum, goal) => sum + getGoalTaskProgress(goal.id, tasks, today).completed,
    0,
  )
  const dueHabits = habits.filter((h) => isHabitScheduledOnDate(h, today))
  const completedHabitsToday = dueHabits.filter((h) =>
    h.completedDates.includes(today),
  ).length

  const firstName = profile.name.trim().split(/\s+/)[0]

  return (
    <section aria-labelledby="home-heading" className="home-section">
      <div className="page-header home-page-header">
        <h2 id="home-heading" className="page-title">
          {firstName ? `Welcome back, ${firstName}` : 'Home'}
        </h2>
        <p className="page-description">
          Your daily overview, streak, and personal affirmations.
        </p>
      </div>

      {/* Activity Streak Card (LeetCode-style) */}
      <div
        className={`home-streak-card ${streak.completedToday ? 'is-active-today' : streak.currentStreak > 0 ? 'is-pending-today' : ''}`}
      >
        <div className="home-streak-main">
          <div className="home-streak-icon-wrap">
            <FlameIcon size={22} />
          </div>
          <div className="home-streak-copy">
            <div className="home-streak-heading-row">
              <span className="home-streak-title">Daily Activity Streak</span>
              <span
                className={`home-streak-status-pill ${streak.completedToday ? 'is-done' : ''}`}
              >
                {streak.completedToday ? 'Completed today' : 'Not yet today'}
              </span>
            </div>
            <p className="home-streak-hint">
              {streak.completedToday
                ? 'You completed a task or habit today—your streak is locked in.'
                : streak.currentStreak > 0
                  ? 'Complete at least 1 task or habit today to keep your streak alive.'
                  : 'Complete at least 1 task or habit in a day to start building a streak.'}
            </p>
          </div>
        </div>

        <div className="home-streak-stats-group">
          <div className="home-streak-counters">
            <div className="home-streak-stat">
              <span className="home-streak-stat-value">
                {streak.currentStreak}
              </span>
              <span className="home-streak-stat-label">
                Current {streak.currentStreak === 1 ? 'day' : 'days'}
              </span>
            </div>
            <div className="home-streak-stat">
              <span className="home-streak-stat-value">
                {streak.longestStreak}
              </span>
              <span className="home-streak-stat-label">
                Longest {streak.longestStreak === 1 ? 'day' : 'days'}
              </span>
            </div>
            <div className="home-streak-stat">
              <span className="home-streak-stat-value">
                {streak.totalActiveDays}
              </span>
              <span className="home-streak-stat-label">Total active</span>
            </div>
          </div>

          <div
            className="home-streak-week"
            aria-label="Last 7 days activity"
          >
            {streak.recentDays.map((day) => {
              const isTodayCell = day.date === today
              return (
                <div
                  key={day.date}
                  className={`home-streak-day ${day.active ? 'is-active' : ''} ${isTodayCell ? 'is-today' : ''}`}
                  title={`${formatShortDate(day.date)}: ${day.active ? 'Active' : 'No completed task or habit'}`}
                >
                  <span className="home-streak-day-dot" />
                  <span className="home-streak-day-label">
                    {getWeekdayInitial(day.date)}
                  </span>
                </div>
              )
            })}
          </div>
        </div>
      </div>

      {/* Daily Affirmations Sequential Schedule */}
      <div className="daily-affirmation-card">
        <div className="daily-affirmation-top">
          <div className="daily-affirmation-title-wrap">
            <span className="daily-affirmation-label">
              <SparkleIcon size={15} />
              <span>
                Daily affirmations
                {todaysAffirmationSlots.length > 0
                  ? ` (${deliveredAffirmationsToday}/${todaysAffirmationSlots.length})`
                  : ''}
              </span>
            </span>
            {todaysAffirmationSlots.length > 0 && (
              <span className="daily-affirmation-window">
                {affirmationSettings.notificationsPaused
                  ? 'Notifications paused'
                  : `Every ${formatIntervalLabel(
                      normalizeAffirmationInterval(
                        affirmationSettings.intervalMinutes,
                      ),
                    )} · ${formatTime(affirmationSettings.windowStart)} – ${formatTime(affirmationSettings.windowEnd)}`}
              </span>
            )}
          </div>
          <button
            type="button"
            className="home-link-btn"
            onClick={() => onNavigate('vision')}
          >
            {affirmations.length > 0
              ? 'Manage affirmations'
              : 'Add affirmations'}
          </button>
        </div>

        {todaysAffirmationSlots.length > 0 ? (
          <div className="daily-affirmation-list">
            {visibleHomeAffirmationSlots.map(({ slot, affirmation }) => {
              const notifyOff =
                affirmationSettings.notificationsPaused ||
                (slot.source === 'date-override' && !affirmation.notifyEnabled)
              const statusLabel =
                slot.status === 'delivered'
                  ? 'Delivered'
                  : slot.status === 'missed'
                    ? 'Missed'
                    : notifyOff
                      ? 'Notify paused'
                      : 'Scheduled'

              return (
                <div
                  key={`${slot.time}-${affirmation.id}-${slot.source}`}
                  className={`daily-affirmation-entry ${slot.status === 'delivered' ? 'is-delivered' : ''}`}
                >
                  <blockquote className="daily-affirmation-quote">
                    &ldquo;{affirmation.text}&rdquo;
                  </blockquote>
                  <div className="daily-affirmation-meta">
                    <span className="daily-affirmation-pill">
                      <BellIcon size={11} />
                      <span>{formatTime(slot.time)}</span>
                    </span>
                    <span className="daily-affirmation-pill is-neutral">
                      {slot.source === 'date-override'
                        ? 'Date override'
                        : 'Daily cycle'}
                    </span>
                    <span
                      className={`daily-affirmation-pill ${slot.status === 'delivered' ? 'is-delivered' : slot.status === 'missed' ? 'is-missed' : 'is-neutral'}`}
                    >
                      {statusLabel}
                    </span>
                  </div>
                </div>
              )
            })}
            {todaysAffirmationSlots.length > visibleHomeAffirmationSlots.length && (
              <button
                type="button"
                className="home-link-btn"
                onClick={() => onNavigate('vision')}
              >
                View full schedule ({todaysAffirmationSlots.length} slots today) →
              </button>
            )}
          </div>
        ) : hasPausedAffirmationsOnly ? (
          <p className="daily-affirmation-empty">
            All saved affirmations are currently paused. Resume them on your
            Vision Board to include them in today&apos;s rotation.
          </p>
        ) : (
          <p className="daily-affirmation-empty">
            Add personal affirmations on your Vision Board to display and
            schedule your daily rotation here.
          </p>
        )}
      </div>

      {/* Minimal Summary Grid */}
      <div className="home-summary-grid">
        <button
          type="button"
          className="home-summary-card"
          onClick={() => onNavigate('planner')}
        >
          <span className="home-summary-label">Today&apos;s plan</span>
          <span className="home-summary-value">
            {todayTasksTotal === 0
              ? 'No tasks due today'
              : `${todayDone} of ${todayTasksTotal} completed`}
          </span>
          <span className="home-summary-action">
            {todayRoutines.length > 0
              ? `${todayRoutinesDone}/${todayRoutines.length} routines · Open Planner →`
              : 'Open Daily Planner →'}
          </span>
        </button>

        <button
          type="button"
          className="home-summary-card"
          onClick={() => onNavigate('tasks')}
        >
          <span className="home-summary-label">Pending today</span>
          <span className="home-summary-value">
            {todayPendingCount}{' '}
            {todayPendingCount === 1 ? 'task' : 'tasks'}
          </span>
          <span
            className={`home-summary-action ${overdueTasksCount > 0 ? 'is-warning' : ''}`}
          >
            {overdueTasksCount > 0
              ? `${overdueTasksCount} overdue · Review Tasks →`
              : 'Open Tasks →'}
          </span>
        </button>

        <button
          type="button"
          className="home-summary-card"
          onClick={() => onNavigate('goals')}
        >
          <span className="home-summary-label">Active goals</span>
          <span className="home-summary-value">
            {activeGoalsCount}{' '}
            {activeGoalsCount === 1 ? 'goal' : 'goals'}
          </span>
          <span className="home-summary-action">
            {totalActiveLinkedTasks > 0
              ? `${completedActiveLinkedTasks}/${totalActiveLinkedTasks} linked tasks · Open Goals →`
              : 'Open Goals →'}
          </span>
        </button>

        <button
          type="button"
          className="home-summary-card"
          onClick={() => onNavigate('habits')}
        >
          <span className="home-summary-label">Habits today</span>
          <span className="home-summary-value">
            {dueHabits.length === 0
              ? 'No habits due today'
              : `${completedHabitsToday} of ${dueHabits.length} done`}
          </span>
          <span className="home-summary-action">Open Habits →</span>
        </button>
      </div>

      {activeGoals.length > 0 && (
        <div className="home-goals-panel">
          <div className="home-goals-header">
            <div>
              <h3 className="home-goals-title">Active Goals Progress</h3>
              <p className="home-goals-subtitle">
                Manual milestones vs. linked task completion.
              </p>
            </div>
            <button
              type="button"
              className="home-link-btn"
              onClick={() => onNavigate('goals')}
            >
              Manage goals →
            </button>
          </div>

          <ul className="home-goals-list">
            {activeGoals.slice(0, 4).map((goal) => {
              const milestone = getGoalMilestoneProgress(goal)
              const linked = getGoalTaskProgress(goal.id, tasks, today)
              return (
                <li key={goal.id} className="home-goal-row">
                  <span className="home-goal-title">{goal.title}</span>
                  <div className="home-goal-metrics">
                    <div className="home-goal-bar-item">
                      <span className="home-goal-bar-label">
                        Milestones {milestone.completed}/{milestone.total} (
                        {milestone.percent}%)
                      </span>
                      <div className="home-goal-track">
                        <div
                          className="home-goal-fill"
                          style={{ width: `${milestone.percent}%` }}
                        />
                      </div>
                    </div>
                    <div className="home-goal-bar-item">
                      <span className="home-goal-bar-label">
                        Linked tasks {linked.completed}/{linked.total} (
                        {linked.percent}%)
                      </span>
                      <div className="home-goal-track">
                        <div
                          className="home-goal-fill is-tasks"
                          style={{ width: `${linked.percent}%` }}
                        />
                      </div>
                    </div>
                  </div>
                </li>
              )
            })}
          </ul>
        </div>
      )}
    </section>
  )
}
