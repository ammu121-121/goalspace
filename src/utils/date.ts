export function getTodayDateString(): string {
  const now = new Date()
  const year = now.getFullYear()
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const day = String(now.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

export function addDays(dateString: string, offset: number): string {
  const [year, month, day] = dateString.split('-').map(Number)
  if (!year || !month || !day) return getTodayDateString()
  const date = new Date(year, month - 1, day)
  date.setDate(date.getDate() + offset)
  const nextYear = date.getFullYear()
  const nextMonth = String(date.getMonth() + 1).padStart(2, '0')
  const nextDay = String(date.getDate()).padStart(2, '0')
  return `${nextYear}-${nextMonth}-${nextDay}`
}

export function formatShortDate(dateValue: string): string {
  if (!dateValue) return ''
  const [year, month, day] = dateValue.split('-').map(Number)
  if (!year || !month || !day) return dateValue
  const date = new Date(year, month - 1, day)
  return date.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  })
}

export function formatPlannerHeadingDate(dateValue: string): string {
  if (!dateValue) return ''
  const [year, month, day] = dateValue.split('-').map(Number)
  if (!year || !month || !day) return dateValue
  const date = new Date(year, month - 1, day)
  const formatted = date.toLocaleDateString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  })

  const today = getTodayDateString()
  if (dateValue === today) return `Today · ${formatted}`
  if (dateValue === addDays(today, 1)) return `Tomorrow · ${formatted}`
  if (dateValue === addDays(today, -1)) return `Yesterday · ${formatted}`
  return formatted
}

export function formatTime(timeValue?: string): string {
  if (!timeValue) return ''
  const [hoursStr, minutesStr] = timeValue.split(':')
  const hours = Number(hoursStr)
  const minutes = Number(minutesStr)
  if (Number.isNaN(hours) || Number.isNaN(minutes)) return timeValue
  const date = new Date()
  date.setHours(hours, minutes, 0, 0)
  return date.toLocaleTimeString(undefined, {
    hour: 'numeric',
    minute: '2-digit',
  })
}

export function formatDuration(minutes?: number): string {
  if (!minutes || minutes <= 0) return ''
  if (minutes < 60) return `${minutes}m`
  const hours = Math.floor(minutes / 60)
  const rem = minutes % 60
  return rem === 0 ? `${hours}h` : `${hours}h ${rem}m`
}

export function parseLocalDateTime(
  dateValue: string,
  timeValue: string,
): Date | null {
  if (!dateValue || !timeValue) return null
  const [year, month, day] = dateValue.split('-').map(Number)
  const [hours, minutes] = timeValue.split(':').map(Number)
  if (
    !Number.isInteger(year) ||
    !Number.isInteger(month) ||
    !Number.isInteger(day) ||
    !Number.isInteger(hours) ||
    !Number.isInteger(minutes)
  ) {
    return null
  }
  const date = new Date(year, month - 1, day, hours, minutes, 0, 0)
  if (
    date.getFullYear() !== year ||
    date.getMonth() !== month - 1 ||
    date.getDate() !== day ||
    date.getHours() !== hours ||
    date.getMinutes() !== minutes
  ) {
    return null
  }
  return date
}

export function isReminderPastDue(
  dateValue: string,
  timeValue: string,
  now: Date = new Date(),
): boolean {
  const scheduled = parseLocalDateTime(dateValue, timeValue)
  if (!scheduled) return false
  return scheduled.getTime() <= now.getTime()
}

export function formatReminderDateTime(
  dateValue: string,
  timeValue: string,
): string {
  const scheduled = parseLocalDateTime(dateValue, timeValue)
  if (!scheduled) return `${dateValue} ${timeValue}`.trim()

  const today = getTodayDateString()
  let dateLabel: string
  if (dateValue === today) {
    dateLabel = 'Today'
  } else if (dateValue === addDays(today, 1)) {
    dateLabel = 'Tomorrow'
  } else if (dateValue === addDays(today, -1)) {
    dateLabel = 'Yesterday'
  } else {
    dateLabel = scheduled.toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    })
  }

  const timeLabel = scheduled.toLocaleTimeString(undefined, {
    hour: 'numeric',
    minute: '2-digit',
  })
  return `${dateLabel} at ${timeLabel}`
}

export function formatCountdown(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds))
  const hours = Math.floor(safe / 3600)
  const minutes = Math.floor((safe % 3600) / 60)
  const seconds = safe % 60
  if (hours > 0) {
    return `${hours}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`
  }
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`
}

export function formatSessionTimestamp(isoString: string): string {
  const date = new Date(isoString)
  if (Number.isNaN(date.getTime())) return isoString
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  const localDateStr = `${year}-${month}-${day}`
  const today = getTodayDateString()

  let dayLabel: string
  if (localDateStr === today) {
    dayLabel = 'Today'
  } else if (localDateStr === addDays(today, -1)) {
    dayLabel = 'Yesterday'
  } else {
    dayLabel = date.toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric',
    })
  }

  const timeLabel = date.toLocaleTimeString(undefined, {
    hour: 'numeric',
    minute: '2-digit',
  })
  return `${dayLabel} · ${timeLabel}`
}

export function formatDateKey(date: Date): string {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

export function getWeekDates(anchorDateStr: string): string[] {
  const [year, month, day] = anchorDateStr.split('-').map(Number)
  if (!year || !month || !day) return []
  const date = new Date(year, month - 1, day)
  const weekday = date.getDay()
  // Monday-start week
  const mondayOffset = weekday === 0 ? -6 : 1 - weekday
  const monday = addDays(anchorDateStr, mondayOffset)
  return Array.from({ length: 7 }, (_, i) => addDays(monday, i))
}

export function getMonthDates(anchorDateStr: string): string[] {
  const [year, month] = anchorDateStr.split('-').map(Number)
  if (!year || !month) return []
  const daysInMonth = new Date(year, month, 0).getDate()
  return Array.from({ length: daysInMonth }, (_, i) => {
    const d = String(i + 1).padStart(2, '0')
    return `${year}-${String(month).padStart(2, '0')}-${d}`
  })
}

export function addMonths(anchorDateStr: string, offset: number): string {
  const [year, month] = anchorDateStr.split('-').map(Number)
  if (!year || !month) return getTodayDateString()
  const target = new Date(year, month - 1 + offset, 1)
  return formatDateKey(target)
}

export function formatWeekRangeLabel(weekDates: string[]): string {
  if (weekDates.length === 0) return ''
  const first = weekDates[0]
  const last = weekDates[weekDates.length - 1]
  const [y1, m1, d1] = first.split('-').map(Number)
  const [y2, m2, d2] = last.split('-').map(Number)
  const start = new Date(y1, m1 - 1, d1)
  const end = new Date(y2, m2 - 1, d2)
  const startLabel = start.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
  })
  const endLabel = end.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  })
  return `${startLabel} – ${endLabel}`
}

export function formatMonthHeading(anchorDateStr: string): string {
  const [year, month] = anchorDateStr.split('-').map(Number)
  if (!year || !month) return anchorDateStr
  return new Date(year, month - 1, 1).toLocaleDateString(undefined, {
    month: 'long',
    year: 'numeric',
  })
}

export function formatWeekdayShort(dateString: string): string {
  const [year, month, day] = dateString.split('-').map(Number)
  if (!year || !month || !day) return dateString
  return new Date(year, month - 1, day).toLocaleDateString(undefined, {
    weekday: 'short',
  })
}
