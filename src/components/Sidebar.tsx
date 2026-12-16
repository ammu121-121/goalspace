import { useEffect } from 'react'
import type { NavItem, NavSection } from '../types/navigation'
import { CloseIcon, LogoIcon, NavIcon } from './Icons'

interface SidebarProps {
  items: NavItem[]
  activeSection: NavSection
  isOpen: boolean
  dueReminderCount?: number
  focusBadge?: string
  onSelect: (section: NavSection) => void
  onClose: () => void
}

export function Sidebar({
  items,
  activeSection,
  isOpen,
  dueReminderCount = 0,
  focusBadge,
  onSelect,
  onClose,
}: SidebarProps) {
  useEffect(() => {
    if (!isOpen) return
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [isOpen, onClose])

  const primaryItems = items.filter((item) => item.group !== 'account')
  const accountItems = items.filter((item) => item.group === 'account')

  const renderItem = (item: NavItem) => {
    const isActive = item.id === activeSection
    const showReminderBadge = item.id === 'reminders' && dueReminderCount > 0
    const showFocusBadge = item.id === 'focus' && Boolean(focusBadge)

    return (
      <li key={item.id}>
        <button
          type="button"
          className={`nav-item ${isActive ? 'is-active' : ''}`}
          aria-current={isActive ? 'page' : undefined}
          onClick={() => onSelect(item.id)}
        >
          <NavIcon section={item.id} />
          <span className="nav-item-label">{item.label}</span>
          {showReminderBadge && (
            <span
              className="nav-badge"
              aria-label={`${dueReminderCount} due reminders`}
            >
              {dueReminderCount}
            </span>
          )}
          {showFocusBadge && (
            <span
              className="nav-badge is-focus"
              aria-label={`Focus timer ${focusBadge}`}
            >
              {focusBadge}
            </span>
          )}
        </button>
      </li>
    )
  }

  return (
    <>
      {isOpen && (
        <div
          className="sidebar-backdrop"
          onClick={onClose}
          aria-hidden="true"
        />
      )}
      <aside
        className={`sidebar ${isOpen ? 'is-open' : ''}`}
        aria-label="Primary navigation"
      >
        <div className="sidebar-top">
          <div className="brand">
            <span className="brand-mark">
              <LogoIcon />
            </span>
            <span>GoalSpace</span>
          </div>
          <button
            type="button"
            className="sidebar-close"
            onClick={onClose}
            aria-label="Close navigation menu"
          >
            <CloseIcon />
          </button>
        </div>

        <nav className="sidebar-nav">
          <ul className="nav-list">{primaryItems.map(renderItem)}</ul>

          {accountItems.length > 0 && (
            <ul className="nav-list nav-list-account">
              {accountItems.map(renderItem)}
            </ul>
          )}
        </nav>
      </aside>
    </>
  )
}
