import { useState } from 'react'
import type { FocusSession } from '../types/focus'
import type { Goal } from '../types/goal'
import type { GrowthEntry, Habit } from '../types/habit'
import type { NavSection } from '../types/navigation'
import type { Task } from '../types/task'
import { computeDayAnalytics, computePeriodAnalytics } from '../utils/analytics'
import {
  addDays,
  addMonths,
  formatDuration,
  formatMonthHeading,
  formatPlannerHeadingDate,
  formatSessionTimestamp,
  formatShortDate,
  formatWeekdayShort,
  formatWeekRangeLabel,
  getMonthDates,
  getTodayDateString,
  getWeekDates,
} from '../utils/date'
import { getGoalMilestoneProgress, getGoalTaskProgress } from '../utils/goals'
import { formatHabitSchedule, getHabitStats, isHabitScheduledOnDate } from '../utils/habits'
import {
  getLocalDateKeyFromIso,
  isTaskCompletedOnDate,
  isTaskScheduledOnDate,
} from '../utils/tasks'
import { ChevronLeftIcon, ChevronRightIcon } from './Icons'
import './ProgressView.css'

type AnalyticsRange = 'daily' | 'weekly' | 'monthly'

interface ProgressViewProps {
  tasks: Task[]
  goals: Goal[]
  focusHistory: FocusSession[]
  habits: Habit[]
  growthEntries: GrowthEntry[]
  onNavigate: (section: NavSection) => void
}

export function ProgressView({
  tasks,
  goals,
  focusHistory,
  habits,
  growthEntries,
  onNavigate,
}: ProgressViewProps) {
  const today = getTodayDateString()
  const [range, setRange] = useState<AnalyticsRange>('daily')
  const [anchorDate, setAnchorDate] = useState<string>(today)

  const weekDates = getWeekDates(anchorDate)
  const monthDates = getMonthDates(anchorDate)

  const activeDates =
    range === 'daily'
      ? [anchorDate]
      : range === 'weekly'
        ? weekDates
        : monthDates

  const period = computePeriodAnalytics(activeDates, tasks, habits, focusHistory)
  const dayAnalytics = computeDayAnalytics(
    anchorDate,
    tasks,
    habits,
    focusHistory,
  )

  // Goals summary (manual milestones vs. linked tasks)
  const completedGoals = goals.filter((g) => g.status === 'completed').length
  const goalBreakdowns = goals.map((goal) => ({
    goal,
    milestone: getGoalMilestoneProgress(goal),
    linkedTasks: getGoalTaskProgress(goal.id, tasks, today),
  }))
  const totalMilestones = goalBreakdowns.reduce(
    (sum, g) => sum + g.milestone.total,
    0,
  )
  const completedMilestones = goalBreakdowns.reduce(
    (sum, g) => sum + g.milestone.completed,
    0,
  )
  const milestonePercent =
    totalMilestones === 0
      ? 0
      : Math.round((completedMilestones / totalMilestones) * 100)
  const totalLinkedTasks = goalBreakdowns.reduce(
    (sum, g) => sum + g.linkedTasks.total,
    0,
  )
  const completedLinkedTasks = goalBreakdowns.reduce(
    (sum, g) => sum + g.linkedTasks.completed,
    0,
  )
  const linkedTasksPercent =
    totalLinkedTasks === 0
      ? 0
      : Math.round((completedLinkedTasks / totalLinkedTasks) * 100)

  // Habit streaks & per-habit stats
  const habitMetrics = habits.map((habit) => ({
    habit,
    stats: getHabitStats(habit, today),
  }))
  const highestActiveStreak = habitMetrics.reduce(
    (max, m) => Math.max(max, m.stats.currentStreak),
    0,
  )
  const highestBestStreak = habitMetrics.reduce(
    (max, m) => Math.max(max, m.stats.bestStreak),
    0,
  )

  const handleStepPeriod = (direction: -1 | 1) => {
    if (range === 'daily') {
      setAnchorDate(addDays(anchorDate, direction))
    } else if (range === 'weekly') {
      setAnchorDate(addDays(anchorDate, direction * 7))
    } else {
      setAnchorDate(addMonths(anchorDate, direction))
    }
  }

  const periodHeading =
    range === 'daily'
      ? formatPlannerHeadingDate(anchorDate)
      : range === 'weekly'
        ? formatWeekRangeLabel(weekDates)
        : formatMonthHeading(anchorDate)

  const isCurrentPeriod =
    range === 'daily'
      ? anchorDate === today
      : range === 'weekly'
        ? weekDates.includes(today)
        : anchorDate.slice(0, 7) === today.slice(0, 7)

  const maxDailyFocusMinutes = Math.max(
    1,
    ...period.days.map((d) => d.focusMinutes),
  )

  // Group month dates into calendar weeks (chunks of 7 or aligned by Monday)
  const monthWeeks: { label: string; dates: string[] }[] = []
  if (range === 'monthly') {
    for (let i = 0; i < monthDates.length; i += 7) {
      const slice = monthDates.slice(i, i + 7)
      const firstDay = Number(slice[0].slice(8, 10))
      const lastDay = Number(slice[slice.length - 1].slice(8, 10))
      monthWeeks.push({
        label: `Days ${firstDay}–${lastDay}`,
        dates: slice,
      })
    }
  }

  const firstMonthWeekday =
    monthDates.length > 0
      ? (() => {
          const [y, m, d] = monthDates[0].split('-').map(Number)
          const wd = new Date(y, m - 1, d).getDay()
          return wd === 0 ? 6 : wd - 1 // Monday = 0 .. Sunday = 6
        })()
      : 0

  // Daily breakdown items
  const dailyTasks = tasks.filter((t) => isTaskScheduledOnDate(t, anchorDate))
  const dailyHabits = habits.filter((h) => {
    if (h.completedDates.includes(anchorDate)) return true
    const createdDate = getLocalDateKeyFromIso(h.createdAt)
    if (createdDate && anchorDate < createdDate) return false
    return isHabitScheduledOnDate(h, anchorDate)
  })
  const dailyFocusSessions = focusHistory.filter(
    (s) => getLocalDateKeyFromIso(s.completedAt) === anchorDate,
  )

  const recentAchievements = [...growthEntries]
    .sort((a, b) => {
      if (a.date !== b.date) return b.date.localeCompare(a.date)
      return b.createdAt.localeCompare(a.createdAt)
    })
    .slice(0, 5)

  return (
    <section aria-labelledby="progress-heading" className="progress-section">
      <div className="progress-header">
        <div className="page-header progress-page-header">
          <h2 id="progress-heading" className="page-title">
            Progress &amp; Analytics
          </h2>
          <p className="page-description">{periodHeading}</p>
        </div>

        <div className="progress-controls">
          <div
            className="progress-range-tabs"
            role="tablist"
            aria-label="Analytics timeframe"
          >
            {(['daily', 'weekly', 'monthly'] as AnalyticsRange[]).map((opt) => (
              <button
                key={opt}
                type="button"
                role="tab"
                aria-selected={range === opt}
                className={`progress-range-tab ${range === opt ? 'is-active' : ''}`}
                onClick={() => setRange(opt)}
              >
                {opt.charAt(0).toUpperCase() + opt.slice(1)}
              </button>
            ))}
          </div>

          <div className="progress-period-nav">
            <button
              type="button"
              className="progress-icon-btn"
              onClick={() => handleStepPeriod(-1)}
              aria-label={`Previous ${range === 'daily' ? 'day' : range === 'weekly' ? 'week' : 'month'}`}
            >
              <ChevronLeftIcon />
            </button>
            {range === 'daily' && (
              <input
                type="date"
                className="progress-date-input"
                value={anchorDate}
                onChange={(e) => {
                  if (e.target.value) setAnchorDate(e.target.value)
                }}
                aria-label="Select analytics date"
              />
            )}
            <button
              type="button"
              className="progress-icon-btn"
              onClick={() => handleStepPeriod(1)}
              aria-label={`Next ${range === 'daily' ? 'day' : range === 'weekly' ? 'week' : 'month'}`}
            >
              <ChevronRightIcon />
            </button>
            <button
              type="button"
              className="progress-today-btn"
              onClick={() => setAnchorDate(today)}
              disabled={isCurrentPeriod}
            >
              Current
            </button>
          </div>
        </div>
      </div>

      {/* Period Summary Cards */}
      <div className="progress-overview-grid">
        <div className="progress-stat-card">
          <span className="progress-stat-label">Tasks completion</span>
          <span className="progress-stat-value">
            {period.taskPercent}%
          </span>
          <span className="progress-stat-sub">
            {period.tasksCompleted} completed · {period.tasksPending} pending (
            {period.tasksTotal} total)
          </span>
        </div>

        <div className="progress-stat-card">
          <span className="progress-stat-label">Goal progress</span>
          <span className="progress-stat-value">
            {totalMilestones > 0 || totalLinkedTasks === 0
              ? `${milestonePercent}%`
              : `${linkedTasksPercent}%`}
          </span>
          <span className="progress-stat-sub">
            {completedGoals}/{goals.length} goals · Milestones{' '}
            {completedMilestones}/{totalMilestones} ({milestonePercent}%) · Tasks{' '}
            {completedLinkedTasks}/{totalLinkedTasks} ({linkedTasksPercent}%)
          </span>
        </div>

        <div className="progress-stat-card">
          <span className="progress-stat-label">Focus time</span>
          <span className="progress-stat-value">
            {period.focusMinutes > 0
              ? formatDuration(period.focusMinutes)
              : '0m'}
          </span>
          <span className="progress-stat-sub">
            {period.focusSessions}{' '}
            {period.focusSessions === 1 ? 'session' : 'sessions'} in period
          </span>
        </div>

        <div className="progress-stat-card">
          <span className="progress-stat-label">Habit consistency</span>
          <span className="progress-stat-value">{period.habitPercent}%</span>
          <span className="progress-stat-sub">
            {period.habitsCompleted} of {period.habitsScheduled} scheduled
          </span>
        </div>
      </div>

      {/* DAILY VIEW */}
      {range === 'daily' && (
        <div className="progress-daily-grid">
          <div className="progress-panel">
            <div className="progress-panel-header">
              <div>
                <h3 className="progress-panel-title">Day Completion</h3>
                <p className="progress-panel-subtitle">
                  Exact task and habit ratios for {formatShortDate(anchorDate)}.
                </p>
              </div>
              <button
                type="button"
                className="progress-link-btn"
                onClick={() => onNavigate('planner')}
              >
                Open Planner →
              </button>
            </div>

            <div className="progress-meter-list">
              <div className="progress-meter-item">
                <div className="progress-meter-top">
                  <span>
                    Tasks ({dayAnalytics.tasksCompleted} done ·{' '}
                    {dayAnalytics.tasksPending} pending)
                  </span>
                  <strong>{dayAnalytics.taskPercent}%</strong>
                </div>
                <div className="progress-bar-track">
                  <div
                    className="progress-bar-fill"
                    style={{ width: `${dayAnalytics.taskPercent}%` }}
                  />
                </div>
              </div>

              <div className="progress-meter-item">
                <div className="progress-meter-top">
                  <span>
                    Habits ({dayAnalytics.habitsCompleted} of{' '}
                    {dayAnalytics.habitsScheduled} scheduled)
                  </span>
                  <strong>{dayAnalytics.habitPercent}%</strong>
                </div>
                <div className="progress-bar-track">
                  <div
                    className="progress-bar-fill is-secondary"
                    style={{ width: `${dayAnalytics.habitPercent}%` }}
                  />
                </div>
              </div>
            </div>

            {dailyTasks.length === 0 ? (
              <p className="progress-empty">
                No tasks scheduled on {formatShortDate(anchorDate)}.
              </p>
            ) : (
              <ul className="progress-breakdown-list">
                {dailyTasks.map((task) => {
                  const done = isTaskCompletedOnDate(task, anchorDate)
                  return (
                    <li key={task.id} className="progress-breakdown-row">
                      <div className="progress-breakdown-main">
                        <span
                          className={`progress-dot ${done ? 'is-done' : ''}`}
                          aria-hidden="true"
                        />
                        <span
                          className={`progress-breakdown-title ${done ? 'is-done' : ''}`}
                        >
                          {task.title}
                        </span>
                      </div>
                      <div className="progress-breakdown-badges">
                        <span className="progress-habit-schedule">
                          {task.type === 'routine' ? 'Routine' : 'Specific Day'}
                        </span>
                        <span
                          className={`progress-habit-pill ${done ? 'is-accent' : ''}`}
                        >
                          {done ? 'Completed' : 'Pending'}
                        </span>
                      </div>
                    </li>
                  )
                })}
              </ul>
            )}
          </div>

          <div className="progress-panel">
            <div className="progress-panel-header">
              <div>
                <h3 className="progress-panel-title">
                  Habits &amp; Focus Sessions
                </h3>
                <p className="progress-panel-subtitle">
                  Activity recorded on {formatShortDate(anchorDate)}.
                </p>
              </div>
            </div>

            {dailyHabits.length === 0 ? (
              <p className="progress-empty">
                No habits scheduled on this day.
              </p>
            ) : (
              <ul className="progress-breakdown-list">
                {dailyHabits.map((habit) => {
                  const done = habit.completedDates.includes(anchorDate)
                  return (
                    <li key={habit.id} className="progress-breakdown-row">
                      <span className="progress-breakdown-title">
                        {habit.name}
                      </span>
                      <span
                        className={`progress-habit-pill ${done ? 'is-accent' : ''}`}
                      >
                        {done ? 'Completed' : 'Missed / Pending'}
                      </span>
                    </li>
                  )
                })}
              </ul>
            )}

            <div className="progress-subdivider">
              <h4 className="progress-subheading">
                Focus sessions ({dailyFocusSessions.length})
              </h4>
              {dailyFocusSessions.length === 0 ? (
                <p className="progress-empty">
                  No focus sessions logged on this date.
                </p>
              ) : (
                <ul className="progress-breakdown-list">
                  {dailyFocusSessions.map((session) => (
                    <li key={session.id} className="progress-breakdown-row">
                      <span className="progress-breakdown-title">
                        {session.targetTitle || 'Unlinked focus session'}
                      </span>
                      <span className="progress-habit-pill is-accent">
                        {formatDuration(session.durationMinutes)} ·{' '}
                        {formatSessionTimestamp(session.completedAt)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      )}

      {/* WEEKLY VIEW */}
      {range === 'weekly' && (
        <>
          <div className="progress-charts-grid">
            <div className="progress-panel">
              <div className="progress-panel-header">
                <div>
                  <h3 className="progress-panel-title">
                    Weekly Completion Chart
                  </h3>
                  <p className="progress-panel-subtitle">
                    Daily task vs. habit completion percentage.
                  </p>
                </div>
                <div className="chart-legend">
                  <span className="legend-item">
                    <span className="legend-swatch is-tasks" />
                    Tasks
                  </span>
                  <span className="legend-item">
                    <span className="legend-swatch is-habits" />
                    Habits
                  </span>
                </div>
              </div>

              <div className="bar-chart" role="img" aria-label="Weekly task and habit completion chart">
                {period.days.map((day) => (
                  <div key={day.date} className="bar-col">
                    <div className="bar-pair">
                      <div
                        className="bar-track"
                        title={`Tasks: ${day.tasksCompleted}/${day.tasksTotal} (${day.taskPercent}%)`}
                      >
                        <div
                          className="bar-fill is-tasks"
                          style={{ height: `${day.taskPercent}%` }}
                        />
                      </div>
                      <div
                        className="bar-track"
                        title={`Habits: ${day.habitsCompleted}/${day.habitsScheduled} (${day.habitPercent}%)`}
                      >
                        <div
                          className="bar-fill is-habits"
                          style={{ height: `${day.habitPercent}%` }}
                        />
                      </div>
                    </div>
                    <span className="bar-label">
                      {formatWeekdayShort(day.date)}
                    </span>
                    <span className="bar-sublabel">{day.date.slice(8, 10)}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="progress-panel">
              <div className="progress-panel-header">
                <div>
                  <h3 className="progress-panel-title">Weekly Focus Time</h3>
                  <p className="progress-panel-subtitle">
                    Minutes logged per day this week.
                  </p>
                </div>
              </div>

              <div className="bar-chart" role="img" aria-label="Weekly focus minutes bar chart">
                {period.days.map((day) => {
                  const heightPercent =
                    day.focusMinutes === 0
                      ? 0
                      : Math.max(
                          8,
                          Math.round(
                            (day.focusMinutes / maxDailyFocusMinutes) * 100,
                          ),
                        )
                  return (
                    <div key={day.date} className="bar-col">
                      <span className="bar-value-label">
                        {day.focusMinutes > 0
                          ? formatDuration(day.focusMinutes)
                          : '0m'}
                      </span>
                      <div
                        className="bar-track is-single"
                        title={`${formatShortDate(day.date)}: ${day.focusMinutes}m`}
                      >
                        <div
                          className="bar-fill is-tasks"
                          style={{ height: `${heightPercent}%` }}
                        />
                      </div>
                      <span className="bar-label">
                        {formatWeekdayShort(day.date)}
                      </span>
                    </div>
                  )
                })}
              </div>
            </div>
          </div>

          <div className="progress-panel">
            <h3 className="progress-panel-title">Date-Wise Breakdown</h3>
            <ul className="progress-table-list">
              {period.days.map((day) => (
                <li
                  key={day.date}
                  className={`progress-table-row ${day.date === today ? 'is-today' : ''}`}
                >
                  <button
                    type="button"
                    className="progress-date-link"
                    onClick={() => {
                      setAnchorDate(day.date)
                      setRange('daily')
                    }}
                  >
                    {formatWeekdayShort(day.date)} · {formatShortDate(day.date)}
                  </button>
                  <div className="progress-table-metrics">
                    <span className="progress-habit-pill">
                      Tasks: {day.tasksCompleted}/{day.tasksTotal} (
                      {day.taskPercent}%)
                    </span>
                    <span className="progress-habit-pill">
                      Habits: {day.habitsCompleted}/{day.habitsScheduled} (
                      {day.habitPercent}%)
                    </span>
                    <span className="progress-habit-pill is-accent">
                      Focus:{' '}
                      {day.focusMinutes > 0
                        ? formatDuration(day.focusMinutes)
                        : '0m'}
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </>
      )}

      {/* MONTHLY VIEW */}
      {range === 'monthly' && (
        <>
          <div className="progress-panel">
            <div className="progress-panel-header">
              <div>
                <h3 className="progress-panel-title">Monthly Activity Grid</h3>
                <p className="progress-panel-subtitle">
                  Click any day to inspect its exact tasks, habits, and focus
                  sessions.
                </p>
              </div>
            </div>

            <div className="month-weekdays" aria-hidden="true">
              {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => (
                <span key={d} className="month-weekday-label">
                  {d}
                </span>
              ))}
            </div>

            <div className="month-calendar-grid">
              {Array.from({ length: firstMonthWeekday }).map((_, idx) => (
                <span key={`pad-${idx}`} className="month-cell is-empty" />
              ))}

              {period.days.map((day) => {
                const totalItems = day.tasksTotal + day.habitsScheduled
                const doneItems = day.tasksCompleted + day.habitsCompleted
                const combinedRate =
                  totalItems === 0
                    ? -1
                    : Math.round((doneItems / totalItems) * 100)
                const levelClass =
                  combinedRate < 0
                    ? day.focusMinutes > 0
                      ? 'level-1'
                      : 'level-0'
                    : combinedRate === 0
                      ? 'level-0'
                      : combinedRate < 40
                        ? 'level-1'
                        : combinedRate < 80
                          ? 'level-2'
                          : 'level-3'

                return (
                  <button
                    key={day.date}
                    type="button"
                    className={`month-cell ${levelClass} ${day.date === today ? 'is-today' : ''}`}
                    onClick={() => {
                      setAnchorDate(day.date)
                      setRange('daily')
                    }}
                    title={`${formatShortDate(day.date)} · Tasks ${day.tasksCompleted}/${day.tasksTotal}, Habits ${day.habitsCompleted}/${day.habitsScheduled}, Focus ${day.focusMinutes}m`}
                    aria-label={`${formatShortDate(day.date)}: ${day.tasksCompleted} of ${day.tasksTotal} tasks, ${day.habitsCompleted} of ${day.habitsScheduled} habits, ${day.focusMinutes} minutes focus`}
                  >
                    <span className="month-cell-num">
                      {Number(day.date.slice(8, 10))}
                    </span>
                  </button>
                )
              })}
            </div>
          </div>

          <div className="progress-panel">
            <h3 className="progress-panel-title">Week-by-Week Breakdown</h3>
            <ul className="progress-table-list">
              {monthWeeks.map((week) => {
                const stats = computePeriodAnalytics(
                  week.dates,
                  tasks,
                  habits,
                  focusHistory,
                )
                return (
                  <li key={week.label} className="progress-table-row">
                    <span className="progress-week-label">{week.label}</span>
                    <div className="progress-table-metrics">
                      <span className="progress-habit-pill">
                        Tasks: {stats.tasksCompleted}/{stats.tasksTotal} (
                        {stats.taskPercent}%)
                      </span>
                      <span className="progress-habit-pill">
                        Habits: {stats.habitsCompleted}/{stats.habitsScheduled} (
                        {stats.habitPercent}%)
                      </span>
                      <span className="progress-habit-pill is-accent">
                        Focus:{' '}
                        {stats.focusMinutes > 0
                          ? formatDuration(stats.focusMinutes)
                          : '0m'}
                      </span>
                    </div>
                  </li>
                )
              })}
            </ul>
          </div>
        </>
      )}

      {/* Goal Progress & Habit Consistency Panels */}
      <div className="progress-bottom-grid">
        <div className="progress-panel">
          <div className="progress-panel-header">
            <div>
              <h3 className="progress-panel-title">Goal Progress</h3>
              <p className="progress-panel-subtitle">
                Manual milestones and linked task progress (unlinked tasks stay
                independent).
              </p>
            </div>
            <button
              type="button"
              className="progress-link-btn"
              onClick={() => onNavigate('goals')}
            >
              Open Goals →
            </button>
          </div>

          {goals.length === 0 ? (
            <p className="progress-empty">No goals created yet.</p>
          ) : (
            <ul className="progress-habit-list">
              {goalBreakdowns.map(({ goal, milestone, linkedTasks }) => {
                return (
                  <li key={goal.id} className="progress-goal-row">
                    <div className="progress-meter-top">
                      <span className="progress-habit-name">{goal.title}</span>
                      <span className="progress-habit-pill">
                        {goal.status === 'completed'
                          ? 'Completed'
                          : goal.status === 'paused'
                            ? 'Paused'
                            : 'Active'}
                      </span>
                    </div>

                    <div className="progress-goal-meters">
                      <div className="progress-goal-submeter">
                        <div className="progress-goal-subtop">
                          <span>
                            Milestones (manual): {milestone.completed}/
                            {milestone.total}
                          </span>
                          <strong>{milestone.percent}%</strong>
                        </div>
                        <div className="progress-bar-track">
                          <div
                            className="progress-bar-fill"
                            style={{ width: `${milestone.percent}%` }}
                          />
                        </div>
                      </div>

                      <div className="progress-goal-submeter">
                        <div className="progress-goal-subtop">
                          <span>
                            Linked tasks: {linkedTasks.completed}/
                            {linkedTasks.total}
                          </span>
                          <strong>{linkedTasks.percent}%</strong>
                        </div>
                        <div className="progress-bar-track">
                          <div
                            className="progress-bar-fill is-secondary"
                            style={{ width: `${linkedTasks.percent}%` }}
                          />
                        </div>
                      </div>
                    </div>
                  </li>
                )
              })}
            </ul>
          )}
        </div>

        <div className="progress-panel">
          <div className="progress-panel-header">
            <div>
              <h3 className="progress-panel-title">Habit Streaks</h3>
              <p className="progress-panel-subtitle">
                Top active streak: {highestActiveStreak}d · Best:{' '}
                {highestBestStreak}d
              </p>
            </div>
            <button
              type="button"
              className="progress-link-btn"
              onClick={() => onNavigate('habits')}
            >
              Open Habits →
            </button>
          </div>

          {habits.length === 0 ? (
            <p className="progress-empty">No habits created yet.</p>
          ) : (
            <ul className="progress-habit-list">
              {habitMetrics.map(({ habit, stats }) => (
                <li key={habit.id} className="progress-habit-row">
                  <div className="progress-habit-main">
                    <span className="progress-habit-name">{habit.name}</span>
                    <span className="progress-habit-schedule">
                      {formatHabitSchedule(habit)}
                    </span>
                  </div>
                  <div className="progress-habit-stats">
                    <span className="progress-habit-pill">
                      {stats.currentStreak}d streak
                    </span>
                    <span className="progress-habit-pill is-accent">
                      {stats.consistencyPercent}%
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {/* Recent Growth Achievements */}
      <div className="progress-panel">
        <div className="progress-panel-header">
          <div>
            <h3 className="progress-panel-title">Personal Growth Highlights</h3>
            <p className="progress-panel-subtitle">
              Latest achievements from your growth timeline.
            </p>
          </div>
          <button
            type="button"
            className="progress-link-btn"
            onClick={() => onNavigate('habits')}
          >
            View timeline →
          </button>
        </div>

        {recentAchievements.length === 0 ? (
          <p className="progress-empty">
            Log personal milestones in Habits &amp; Growth to see your recent
            achievements here.
          </p>
        ) : (
          <ul className="progress-growth-list">
            {recentAchievements.map((entry) => (
              <li key={entry.id} className="progress-growth-item">
                <div>
                  <span className="progress-growth-title">{entry.title}</span>
                  {entry.note && (
                    <p className="progress-growth-note">{entry.note}</p>
                  )}
                </div>
                <span className="progress-growth-date">
                  {formatShortDate(entry.date)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  )
}
