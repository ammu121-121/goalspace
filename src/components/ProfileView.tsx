import { useState, type FormEvent } from 'react'
import type { FocusSession } from '../types/focus'
import type { Goal } from '../types/goal'
import type { GrowthEntry, Habit } from '../types/habit'
import type { UserProfile } from '../types/profile'
import type { Task } from '../types/task'
import { formatDuration } from '../utils/date'
import { getProfileInitials } from '../utils/profile'
import './ProfileView.css'

interface ProfileViewProps {
  profile: UserProfile
  tasks: Task[]
  goals: Goal[]
  focusHistory: FocusSession[]
  habits: Habit[]
  growthEntries: GrowthEntry[]
  onSaveProfile: (nextProfile: UserProfile) => void
}

export function ProfileView({
  profile,
  tasks,
  goals,
  focusHistory,
  habits,
  growthEntries,
  onSaveProfile,
}: ProfileViewProps) {
  const [name, setName] = useState(profile.name)
  const [role, setRole] = useState(profile.role)
  const [bio, setBio] = useState(profile.bio)
  const [dailyTaskTarget, setDailyTaskTarget] = useState(
    String(profile.dailyTaskTarget),
  )
  const [weeklyFocusHoursTarget, setWeeklyFocusHoursTarget] = useState(
    String(profile.weeklyFocusHoursTarget),
  )
  const [savedNotice, setSavedNotice] = useState('')

  const completedTasks = tasks.reduce(
    (sum, t) =>
      sum + (t.type === 'routine' ? t.completedDates.length : t.completed ? 1 : 0),
    0,
  )
  const completedGoals = goals.filter((g) => g.status === 'completed').length
  const totalFocusMinutes = focusHistory.reduce(
    (sum, s) => sum + s.durationMinutes,
    0,
  )
  const totalHabitCheckIns = habits.reduce(
    (sum, h) => sum + h.completedDates.length,
    0,
  )

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault()
    const parsedDaily = Number(dailyTaskTarget)
    const parsedWeekly = Number(weeklyFocusHoursTarget)

    onSaveProfile({
      name: name.trim(),
      role: role.trim(),
      bio: bio.trim(),
      dailyTaskTarget:
        Number.isFinite(parsedDaily) && parsedDaily >= 1
          ? Math.min(50, Math.round(parsedDaily))
          : profile.dailyTaskTarget,
      weeklyFocusHoursTarget:
        Number.isFinite(parsedWeekly) && parsedWeekly >= 1
          ? Math.min(100, Math.round(parsedWeekly))
          : profile.weeklyFocusHoursTarget,
    })
    setSavedNotice('Profile preferences saved locally.')
  }

  return (
    <section aria-labelledby="profile-heading" className="profile-section">
      <div className="page-header profile-page-header">
        <h2 id="profile-heading" className="page-title">
          Profile
        </h2>
        <p className="page-description">
          Personalize your local workspace identity and daily targets.
        </p>
      </div>

      {/* Identity Summary Banner */}
      <div className="profile-hero-card">
        <div className="profile-avatar" aria-hidden="true">
          {getProfileInitials(name)}
        </div>
        <div className="profile-hero-info">
          <h3 className="profile-hero-name">
            {name.trim() || 'GoalSpace Member'}
          </h3>
          <p className="profile-hero-role">
            {role.trim() || 'Add your role or focus tagline below'}
          </p>
        </div>
      </div>

      {/* Edit Profile Form */}
      <form className="profile-form-card" onSubmit={handleSubmit}>
        <h3 className="profile-card-title">Personal details</h3>

        <div className="profile-form-grid">
          <div className="profile-field">
            <label htmlFor="profile-name" className="profile-label">
              Display name
            </label>
            <input
              id="profile-name"
              type="text"
              className="profile-input"
              placeholder="e.g., Alex Morgan"
              value={name}
              onChange={(e) => {
                setName(e.target.value)
                if (savedNotice) setSavedNotice('')
              }}
            />
          </div>

          <div className="profile-field">
            <label htmlFor="profile-role" className="profile-label">
              Role or focus area
            </label>
            <input
              id="profile-role"
              type="text"
              className="profile-input"
              placeholder="e.g., Product Designer"
              value={role}
              onChange={(e) => {
                setRole(e.target.value)
                if (savedNotice) setSavedNotice('')
              }}
            />
          </div>

          <div className="profile-field profile-field-full">
            <label htmlFor="profile-bio" className="profile-label">
              Personal motto or bio (optional)
            </label>
            <textarea
              id="profile-bio"
              className="profile-input profile-textarea"
              rows={2}
              placeholder="What keeps you grounded and focused?"
              value={bio}
              onChange={(e) => {
                setBio(e.target.value)
                if (savedNotice) setSavedNotice('')
              }}
            />
          </div>

          <div className="profile-field">
            <label htmlFor="profile-daily-tasks" className="profile-label">
              Daily task target
            </label>
            <input
              id="profile-daily-tasks"
              type="number"
              min={1}
              max={50}
              className="profile-input"
              value={dailyTaskTarget}
              onChange={(e) => {
                setDailyTaskTarget(e.target.value)
                if (savedNotice) setSavedNotice('')
              }}
            />
          </div>

          <div className="profile-field">
            <label htmlFor="profile-weekly-focus" className="profile-label">
              Weekly focus target (hours)
            </label>
            <input
              id="profile-weekly-focus"
              type="number"
              min={1}
              max={100}
              className="profile-input"
              value={weeklyFocusHoursTarget}
              onChange={(e) => {
                setWeeklyFocusHoursTarget(e.target.value)
                if (savedNotice) setSavedNotice('')
              }}
            />
          </div>
        </div>

        <div className="profile-form-footer">
          {savedNotice ? (
            <span className="profile-saved-notice" role="status">
              {savedNotice}
            </span>
          ) : (
            <span />
          )}
          <button type="submit" className="profile-btn-primary">
            Save profile
          </button>
        </div>
      </form>

      {/* Lifetime Workspace Snapshot */}
      <div className="profile-stats-card">
        <h3 className="profile-card-title">Workspace summary</h3>
        <div className="profile-stats-grid">
          <div className="profile-stat-item">
            <span className="profile-stat-value">{completedTasks}</span>
            <span className="profile-stat-label">Tasks completed</span>
          </div>
          <div className="profile-stat-item">
            <span className="profile-stat-value">{completedGoals}</span>
            <span className="profile-stat-label">Goals achieved</span>
          </div>
          <div className="profile-stat-item">
            <span className="profile-stat-value">
              {totalFocusMinutes > 0 ? formatDuration(totalFocusMinutes) : '0m'}
            </span>
            <span className="profile-stat-label">Focus logged</span>
          </div>
          <div className="profile-stat-item">
            <span className="profile-stat-value">{totalHabitCheckIns}</span>
            <span className="profile-stat-label">Habit check-ins</span>
          </div>
          <div className="profile-stat-item">
            <span className="profile-stat-value">{growthEntries.length}</span>
            <span className="profile-stat-label">Growth milestones</span>
          </div>
        </div>
      </div>
    </section>
  )
}
