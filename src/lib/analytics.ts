import type { CalEvent, EventColor } from '../app/calendar/lib'

export const CATEGORIES = ['Classes', 'Study', 'Fitness', 'Social', 'Meals and breaks', 'Personal', 'Other'] as const
type BuiltInCategory = (typeof CATEGORIES)[number]
export type Category = string
export const TIME_SLOTS = ['Morning', 'Afternoon', 'Evening', 'Late'] as const
export type TimeSlot = (typeof TIME_SLOTS)[number]

export type AnalyticsEvent = Pick<CalEvent, 'id' | 'title' | 'date' | 'description' | 'color'> & {
  start?: string
  end?: string
}

const CUSTOM_CATEGORY_COLORS: readonly EventColor[] = ['lavender', 'mint', 'blue', 'peach']

export function categoryColor(category: Category): EventColor {
  const builtInCategory = CATEGORIES.find((candidate) => candidate === category)
  const builtInColor = builtInCategory ? CATEGORY_COLORS[builtInCategory] : undefined
  if (builtInColor) return builtInColor
  let hash = 0
  for (const character of category) hash = (hash * 31 + character.charCodeAt(0)) >>> 0
  return CUSTOM_CATEGORY_COLORS[hash % CUSTOM_CATEGORY_COLORS.length]
}

export interface DaySummary {
  date: Date
  minutesByCategory: Record<Category, number>
  minutesByTimeSlot: Record<TimeSlot, number>
  allDayCount: number
  overlaps: number
  totalMinutes: number
}

export interface WeekSummary {
  start: Date
  end: Date
  days: DaySummary[]
  categories: readonly Category[]
  minutesByCategory: Record<Category, number>
  totalMinutes: number
  freeTimeMinutes: number
  allDayCount: number
  overlaps: number
  invalidCount: number
}

export interface WeekComparison {
  minutesByCategory: Record<Category, number>
  totalMinutes: number
  breaksMinutes: number
  studyMinutes: number
}

export interface WeekRange {
  start: Date
  end: Date
}

export type CategoryResolver = (event: AnalyticsEvent) => Category

export const FREE_TIME_CATEGORY = 'Free Time'

export interface MonthSummary {
  start: Date
  end: Date
  days: DaySummary[]
  categories: readonly Category[]
  minutesByCategory: Record<Category, number>
  totalMinutes: number
  freeTimeMinutes: number
  countedDays: number
  invalidCount: number
}

const GROUPED_CATEGORIES = ['Classes', 'Study', 'Meals and breaks'] as const

const KEYWORDS: Readonly<Record<(typeof GROUPED_CATEGORIES)[number], readonly string[]>> = {
  Classes: [
    'lecture',
    'lectures',
    'class',
    'classes',
    'lab',
    'labs',
    'seminar',
    'seminars',
    'tutorial',
    'tutorials',
    'workshop',
    'workshops',
    'proctor',
    'course',
    'dip-math',
    'mathematics',
    'statistics',
    'data structures',
    'database management',
    'object oriented',
    'digital logic',
    'computer organization',
    'full stack development',
  ],
  Study: ['study', 'studying', 'revise', 'revising', 'revision', 'review', 'reviewing', 'notes', 'assignment', 'assignments', 'homework', 'exam', 'exams', 'quiz', 'prep'],
  'Meals and breaks': ['dinner', 'lunch', 'breakfast', 'break', 'breaks', 'coffee', 'reset', 'snack', 'tea', 'nap', 'rest'],
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function matchesKeyword(text: string, keyword: string): boolean {
  return new RegExp(`\\b${escapeRegex(keyword)}\\b`, 'i').test(text)
}

export function normalizeEventCategoryName(title: string): Category {
  const cleaned = title.trim().replace(/\s+/g, ' ')
  if (!cleaned) return 'Other'
  const lower = cleaned.toLowerCase()
  const builtIn = CATEGORIES.find((category) => category.toLowerCase() === lower)
  if (builtIn) return builtIn
  return lower.charAt(0).toUpperCase() + lower.slice(1)
}

export function collectAnalyticsCategories(
  events: readonly AnalyticsEvent[],
  customCategories: readonly Category[] = [],
  categoryOf: CategoryResolver = categorise,
): Category[] {
  const seen = new Set<string>()
  const result: Category[] = []
  const add = (category: Category) => {
    const trimmed = category.trim()
    if (!trimmed) return
    const key = trimmed.toLowerCase()
    if (seen.has(key)) return
    seen.add(key)
    result.push(trimmed)
  }

  for (const category of CATEGORIES) add(category)
  for (const event of events) {
    const category = canonicalCategory(categoryOf(event))
    if (category.toLowerCase() !== FREE_TIME_CATEGORY.toLowerCase()) add(category)
  }
  for (const category of customCategories) {
    if (category.trim().toLowerCase() !== FREE_TIME_CATEGORY.toLowerCase()) add(category)
  }
  return result
}

export const CATEGORY_COLORS: Readonly<Record<BuiltInCategory, EventColor>> = {
  Classes: 'blue',
  Study: 'lavender',
  Fitness: 'mint',
  Social: 'peach',
  'Meals and breaks': 'peach',
  Personal: 'blue',
  Other: 'mint',
}

const validDate = (date: Date) => !Number.isNaN(date.getTime())

function parseLocalDate(value: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value)
  if (!match) return null
  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  const date = new Date(year, month - 1, day)
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day ? date : null
}

function localDateKey(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

function emptyMinutes(categories: readonly Category[] = CATEGORIES): Record<Category, number> {
  return Object.fromEntries(categories.map((category) => [category, 0]))
}

function emptySlots(): Record<TimeSlot, number> {
  return { Morning: 0, Afternoon: 0, Evening: 0, Late: 0 }
}

function addCalendarDays(date: Date, amount: number): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + amount)
}

function parseLocalTime(date: Date, value: string): Date | null {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(value)
  if (!match) return null
  const result = new Date(date.getFullYear(), date.getMonth(), date.getDate(), Number(match[1]), Number(match[2]))
  return result.getHours() === Number(match[1]) && result.getMinutes() === Number(match[2]) ? result : null
}

function isAnalyticsEvent(event: AnalyticsEvent): boolean {
  return Boolean(
    event &&
      typeof event.id === 'string' &&
      typeof event.title === 'string' &&
      typeof event.date === 'string' &&
      typeof event.description === 'string' &&
      typeof event.color === 'string' &&
      ['lavender', 'mint', 'blue', 'peach'].includes(event.color),
  )
}

function canonicalCategory(category: Category): Category {
  return category.trim().toLowerCase() === FREE_TIME_CATEGORY.toLowerCase() ? FREE_TIME_CATEGORY : category
}

function canonicalCategories(categories: readonly Category[]): Category[] {
  const result: Category[] = []
  const seen = new Set<string>()
  for (const category of categories) {
    const canonical = canonicalCategory(category)
    const key = canonical.toLowerCase()
    if (!seen.has(key)) {
      seen.add(key)
      result.push(canonical)
    }
  }
  return result
}

function parseAnalyticsTime(date: Date, value: string): Date | null {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(value)
  if (!match) return null
  const result = new Date(date.getFullYear(), date.getMonth(), date.getDate(), Number(match[1]), Number(match[2]))
  return result
}

function mergeIntervals(intervals: Array<{ start: number; end: number }>): Array<{ start: number; end: number }> {
  const sorted = intervals
    .filter((interval) => interval.end > interval.start)
    .sort((a, b) => a.start - b.start || b.end - a.end)
  const merged: Array<{ start: number; end: number }> = []
  for (const interval of sorted) {
    const previous = merged[merged.length - 1]
    if (!previous || interval.start > previous.end) merged.push({ ...interval })
    else if (interval.end > previous.end) previous.end = interval.end
  }
  return merged
}

/** Calculate display-only Free Time from the union of occupied calendar intervals. */
export function calculateFreeTime(
  events: readonly AnalyticsEvent[],
  start: Date,
  end: Date,
  now: Date = new Date(),
  categoryOf: CategoryResolver = categorise,
): { days: Array<{ date: Date; minutes: number }>; totalMinutes: number } {
  const days: Array<{ date: Date; minutes: number }> = []
  if (!validDate(start) || !validDate(end)) return { days, totalMinutes: 0 }
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())

  for (let date = new Date(start.getFullYear(), start.getMonth(), start.getDate()); date <= end; date = addCalendarDays(date, 1)) {
    let availableMinutes = 0
    const dayStart = new Date(date.getFullYear(), date.getMonth(), date.getDate())
    if (dayStart <= today) {
      const windowStart = new Date(date.getFullYear(), date.getMonth(), date.getDate(), 7, 0)
      const windowEnd = new Date(date.getFullYear(), date.getMonth(), date.getDate(), 22, 0)
      const elapsedEnd = dayStart.getTime() === today.getTime()
        ? new Date(now.getFullYear(), now.getMonth(), now.getDate(), now.getHours(), now.getMinutes())
        : windowEnd
      const countedEnd = new Date(Math.min(windowEnd.getTime(), elapsedEnd.getTime()))
      if (countedEnd > windowStart) {
        const intervals: Array<{ start: number; end: number }> = []
        for (const event of events) {
          if (!isAnalyticsEvent(event)) continue
          if (canonicalCategory(categoryOf(event)).toLowerCase() === FREE_TIME_CATEGORY.toLowerCase()) continue
          const eventDate = parseLocalDate(event.date)
          if (!eventDate) continue
          if (!event.start && !event.end) {
            if (localDateKey(eventDate) === localDateKey(date)) {
              intervals.push({ start: windowStart.getTime(), end: countedEnd.getTime() })
            }
            continue
          }
          if (!event.start || !event.end) continue

          const eventStart = parseAnalyticsTime(eventDate, event.start)
          let eventEnd = parseAnalyticsTime(eventDate, event.end)
          if (!eventStart || !eventEnd) continue
          if (eventEnd <= eventStart) eventEnd = new Date(eventEnd.getFullYear(), eventEnd.getMonth(), eventEnd.getDate() + 1, eventEnd.getHours(), eventEnd.getMinutes())

          const clippedStart = Math.max(eventStart.getTime(), windowStart.getTime())
          const clippedEnd = Math.min(eventEnd.getTime(), countedEnd.getTime())
          if (clippedEnd > clippedStart) intervals.push({ start: clippedStart, end: clippedEnd })
        }
        const occupied = mergeIntervals(intervals)
        let freeMs = Math.max(0, countedEnd.getTime() - windowStart.getTime())
        for (const interval of occupied) freeMs -= interval.end - interval.start
        availableMinutes = Math.max(0, freeMs / 60_000)
      }
    }
    days.push({ date: new Date(date), minutes: availableMinutes })
  }
  return { days, totalMinutes: days.reduce((sum, day) => sum + day.minutes, 0) }
}

/** Match academic/study/meal keywords first, otherwise group case-insensitively by event name. */
export function categorise(event: AnalyticsEvent): Category {
  const matchText = (text: string): Category | undefined => {
    const trimmed = text.trim()
    if (!trimmed) return undefined
    const matched = GROUPED_CATEGORIES.find((category) => KEYWORDS[category].some((word) => matchesKeyword(trimmed, word)))
    if (matched) return matched
    if (/\broom\s+[a-z0-9]/i.test(trimmed)) return 'Classes'
    return undefined
  }

  return matchText(event.title) ?? matchText(event.description) ?? normalizeEventCategoryName(event.title)
}

export function getWeekRange(date: Date, weekStart: number): WeekRange | null {
  if (!validDate(date) || !Number.isInteger(weekStart) || weekStart < 0 || weekStart > 6) return null
  const start = addCalendarDays(date, -((date.getDay() - weekStart + 7) % 7))
  return { start, end: addCalendarDays(start, 6) }
}

export function summariseWeek(
  events: readonly AnalyticsEvent[],
  weekStart: Date,
  categoryOf: CategoryResolver = categorise,
  categories: readonly Category[] = CATEGORIES,
): WeekSummary {
  const categoryNames = canonicalCategories([...new Set(categories)])
    .filter((category) => category.toLowerCase() !== FREE_TIME_CATEGORY.toLowerCase())
  const safeWeekStart = validDate(weekStart) ? weekStart : new Date(0)
  const range = getWeekRange(safeWeekStart, safeWeekStart.getDay())
  const start = range?.start ?? new Date(safeWeekStart)
  const end = range?.end ?? new Date(safeWeekStart)
  const days = Array.from({ length: 7 }, (_, index): DaySummary => ({
    date: addCalendarDays(start, index),
    minutesByCategory: emptyMinutes(categoryNames),
    minutesByTimeSlot: emptySlots(),
    allDayCount: 0,
    overlaps: 0,
    totalMinutes: 0,
  }))
  let invalidCount = 0

  if (!validDate(weekStart)) {
    return { start, end, days, categories: categoryNames, minutesByCategory: emptyMinutes(categoryNames), totalMinutes: 0, freeTimeMinutes: 0, allDayCount: 0, overlaps: 0, invalidCount: events.length }
  }

  const weekStartMs = new Date(start.getFullYear(), start.getMonth(), start.getDate()).getTime()
  const weekEndMs = new Date(end.getFullYear(), end.getMonth(), end.getDate() + 1).getTime()
  const intervals = days.map(() => [] as { start: number; end: number; category: Category }[])

  for (const event of events) {
    if (!isAnalyticsEvent(event)) {
      invalidCount++
      continue
    }
    const eventDate = parseLocalDate(event.date)
    if (!eventDate) {
      invalidCount++
      continue
    }
    const dayIndex = days.findIndex((day) => localDateKey(day.date) === localDateKey(eventDate))
    if (!event.start && !event.end) {
      if (dayIndex >= 0 && dayIndex < 7) days[dayIndex].allDayCount++
      continue
    }
    if (!event.start || !event.end) {
      invalidCount++
      continue
    }
    const eventStart = parseLocalTime(eventDate, event.start)
    const sameDayEnd = parseLocalTime(eventDate, event.end)
    if (!eventStart || !sameDayEnd) {
      invalidCount++
      continue
    }
    if (sameDayEnd.getTime() === eventStart.getTime()) continue
    const eventEnd = sameDayEnd.getTime() < eventStart.getTime()
      ? parseLocalTime(addCalendarDays(eventDate, 1), event.end)
      : sameDayEnd
    if (!eventEnd) {
      invalidCount++
      continue
    }
    const resolvedCategory = canonicalCategory(categoryOf(event))
    if (resolvedCategory.toLowerCase() === FREE_TIME_CATEGORY.toLowerCase()) continue
    const clippedStart = Math.max(eventStart.getTime(), weekStartMs)
    const clippedEnd = Math.min(eventEnd.getTime(), weekEndMs)
    if (clippedEnd <= clippedStart) continue

    let cursor = clippedStart
    while (cursor < clippedEnd) {
      const currentDay = new Date(cursor)
      const nextDay = new Date(currentDay.getFullYear(), currentDay.getMonth(), currentDay.getDate() + 1)
      const segmentEnd = Math.min(clippedEnd, nextDay.getTime())
      const index = days.findIndex((day) => localDateKey(day.date) === localDateKey(currentDay))
      if (index >= 0 && index < 7 && segmentEnd > cursor) {
        intervals[index].push({ start: cursor, end: segmentEnd, category: resolvedCategory })
      }
      cursor = segmentEnd
    }
  }

  days.forEach((day, index) => {
    const sorted = intervals[index].sort((a, b) => a.start - b.start || a.end - b.end)
    let occupiedUntil = new Date(day.date.getFullYear(), day.date.getMonth(), day.date.getDate()).getTime()
    for (const interval of sorted) {
      const startMs = Math.max(interval.start, occupiedUntil)
      if (interval.start < occupiedUntil) day.overlaps++
      if (interval.end <= startMs) continue
      const minutes = (interval.end - startMs) / 60_000
      day.minutesByCategory[interval.category] += minutes
      day.totalMinutes += minutes
      let slotCursor = startMs
      while (slotCursor < interval.end) {
        const slotDate = new Date(slotCursor)
        const hour = slotDate.getHours()
        const slot: TimeSlot = hour >= 6 && hour < 12 ? 'Morning' : hour >= 12 && hour < 17 ? 'Afternoon' : hour >= 17 && hour < 22 ? 'Evening' : 'Late'
        const boundary = hour < 6
          ? new Date(slotDate.getFullYear(), slotDate.getMonth(), slotDate.getDate(), 6)
          : hour < 12
            ? new Date(slotDate.getFullYear(), slotDate.getMonth(), slotDate.getDate(), 12)
            : hour < 17
              ? new Date(slotDate.getFullYear(), slotDate.getMonth(), slotDate.getDate(), 17)
              : hour < 22
                ? new Date(slotDate.getFullYear(), slotDate.getMonth(), slotDate.getDate(), 22)
                : new Date(slotDate.getFullYear(), slotDate.getMonth(), slotDate.getDate() + 1, 6)
        const slotEnd = Math.min(boundary.getTime(), interval.end)
        day.minutesByTimeSlot[slot] += (slotEnd - slotCursor) / 60_000
        slotCursor = slotEnd
      }
      occupiedUntil = interval.end
    }
  })

  const minutesByCategory = emptyMinutes(categoryNames)
  for (const day of days) {
    for (const category of categoryNames) minutesByCategory[category] += day.minutesByCategory[category]
  }
  const freeTime = calculateFreeTime(events, start, end, new Date(), categoryOf)
  const summary = {
    start,
    end,
    days,
    categories: categoryNames,
    minutesByCategory,
    totalMinutes: days.reduce((sum, day) => sum + day.totalMinutes, 0),
    freeTimeMinutes: freeTime.totalMinutes,
    allDayCount: days.reduce((sum, day) => sum + day.allDayCount, 0),
    overlaps: days.reduce((sum, day) => sum + day.overlaps, 0),
    invalidCount,
  }
  const mergedMinutesByCategory = emptyMinutes(categoryNames)
  for (const day of days) {
    for (const category of categoryNames) mergedMinutesByCategory[category] += day.minutesByCategory[category]
  }
  summary.minutesByCategory = mergedMinutesByCategory
  summary.totalMinutes = days.reduce((sum, day) => sum + day.totalMinutes, 0)
  return summary
}

export function summariseMonth(
  events: readonly AnalyticsEvent[],
  month: Date,
  categoryOf: CategoryResolver = categorise,
  categories: readonly Category[] = CATEGORIES,
  now: Date = new Date(),
): MonthSummary {
  const start = new Date(month.getFullYear(), month.getMonth(), 1)
  const end = new Date(month.getFullYear(), month.getMonth() + 1, 0)
  const categoryNames = canonicalCategories([...categories])
    .filter((category) => category.toLowerCase() !== FREE_TIME_CATEGORY.toLowerCase())
  const days: DaySummary[] = []
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const countedEnd = end > today ? today : end
  const countedDays = countedEnd >= start
    ? Math.floor((countedEnd.getTime() - start.getTime()) / 86_400_000) + 1
    : 0

  for (let cursor = new Date(start); cursor <= end; cursor = addCalendarDays(cursor, 1)) {
    days.push({
      date: new Date(cursor),
      minutesByCategory: emptyMinutes(categoryNames),
      minutesByTimeSlot: emptySlots(),
      allDayCount: 0,
      overlaps: 0,
      totalMinutes: 0,
    })
  }

  const weeks = new Map<number, WeekSummary>()
  for (let cursor = addCalendarDays(start, -start.getDay()); cursor <= end; cursor = addCalendarDays(cursor, 7)) {
    const weekStart = getWeekRange(cursor, 0)?.start ?? cursor
    if (!weeks.has(weekStart.getTime())) {
      weeks.set(weekStart.getTime(), summariseWeek(events, weekStart, categoryOf, categoryNames))
    }
  }
  for (const week of weeks.values()) {
    for (const day of week.days) {
      const index = days.findIndex((candidate) => localDateKey(candidate.date) === localDateKey(day.date))
      if (index < 0) continue
      days[index] = day
    }
  }

  const counted = days.filter((day) => day.date <= today)
  const freeTime = calculateFreeTime(events, start, countedEnd, now, categoryOf)
  const minutesByCategory = emptyMinutes(categoryNames)
  for (const day of counted) {
    for (const category of categoryNames) {
      minutesByCategory[category] += day.minutesByCategory[category] ?? 0
    }
  }
  return {
    start,
    end,
    days: counted,
    categories: categoryNames,
    minutesByCategory,
    totalMinutes: counted.reduce((sum, day) => sum + day.totalMinutes, 0),
    freeTimeMinutes: freeTime.totalMinutes,
    countedDays,
    invalidCount: 0,
  }
}

export function compareWeeks(a: WeekSummary, b: WeekSummary): WeekComparison {
  const categories = [...new Set([...a.categories, ...b.categories])]
  const minutesByCategory = emptyMinutes(categories)
  for (const category of categories) minutesByCategory[category] = (a.minutesByCategory[category] ?? 0) - (b.minutesByCategory[category] ?? 0)
  return {
    minutesByCategory,
    totalMinutes: a.totalMinutes - b.totalMinutes,
    breaksMinutes: minutesByCategory['Meals and breaks'],
    studyMinutes: minutesByCategory.Study,
  }
}

export function formatPercentChange(difference: number, baseline: number): string {
  if (baseline === 0) return difference === 0 ? '0%' : 'new'
  return `${Math.round(Math.abs(difference / baseline) * 100)}%`
}
