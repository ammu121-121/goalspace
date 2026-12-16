import type { Theme } from '../types/navigation'
import type { UserProfile } from '../types/profile'
import { MenuIcon, MoonIcon, SunIcon } from './Icons'
import { getProfileInitials } from '../utils/profile'

interface HeaderProps {
  title: string
  theme: Theme
  profile: UserProfile
  onToggleTheme: () => void
  onOpenMenu: () => void
  onOpenProfile: () => void
}

export function Header({
  title,
  theme,
  profile,
  onToggleTheme,
  onOpenMenu,
  onOpenProfile,
}: HeaderProps) {
  const nextThemeLabel = theme === 'light' ? 'Dark' : 'Light'
  const displayName = profile.name.trim()

  return (
    <header className="app-header">
      <div className="header-left">
        <button
          type="button"
          className="menu-button"
          onClick={onOpenMenu}
          aria-label="Open navigation menu"
        >
          <MenuIcon />
        </button>
        <h1 className="header-title">{title}</h1>
      </div>

      <div className="header-actions">
        <button
          type="button"
          className="theme-toggle"
          onClick={onToggleTheme}
          aria-label={`Switch to ${nextThemeLabel.toLowerCase()} theme`}
        >
          {theme === 'light' ? <MoonIcon /> : <SunIcon />}
          <span className="theme-toggle-label">{nextThemeLabel} mode</span>
        </button>

        <button
          type="button"
          className="header-profile-btn"
          onClick={onOpenProfile}
          aria-label="Open profile"
          title={displayName || 'Profile'}
        >
          <span className="header-profile-avatar">
            {getProfileInitials(displayName)}
          </span>
          {displayName && (
            <span className="header-profile-name">{displayName}</span>
          )}
        </button>
      </div>
    </header>
  )
}
