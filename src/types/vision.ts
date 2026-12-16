export interface VisionItem {
  id: string
  imageDataUrl: string
  caption: string
  description: string
  createdAt: string
}

export interface VisionItemDraft {
  imageDataUrl: string
  caption: string
  description: string
}

export type AffirmationScheduleMode = 'daily' | 'specific-date'

export interface Affirmation {
  id: string
  text: string
  scheduleMode?: AffirmationScheduleMode
  scheduledDate: string
  paused?: boolean
  notifyEnabled: boolean
  notifyTime?: string
  notifiedAt?: string
  notifiedDate?: string
  createdAt: string
}

export interface AffirmationDraft {
  text: string
  scheduleMode?: AffirmationScheduleMode
  scheduledDate: string
  paused?: boolean
  notifyEnabled: boolean
  notifyTime?: string
}

export interface AffirmationSettings {
  notificationsPaused: boolean
  windowStart: string
  windowEnd: string
  intervalMinutes: number
}

export type AffirmationDeliveryStatus = 'pending' | 'delivered' | 'missed'

export interface ScheduledAffirmationSlot {
  affirmationId: string
  time: string
  source: 'daily-rotation' | 'date-override'
  status: AffirmationDeliveryStatus
  deliveredAt?: string
}

export interface DailyAffirmationSchedule {
  date: string
  windowStart: string
  windowEnd: string
  intervalMinutes?: number
  startCycleIndex?: number
  nextCycleIndex?: number
  slots: ScheduledAffirmationSlot[]
}
