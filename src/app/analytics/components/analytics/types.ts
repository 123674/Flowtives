import type { Category, WeekSummary } from '../../../../lib/analytics'

export const ANALYTICS_CATEGORY_TINTS: Record<string, string> = {
  lavender: '#7b6df0',
  mint: '#3f9c80',
  blue: '#5b8fdc',
  peach: '#ec9a70',
}

export interface AnalyticsDataProps {
  current: WeekSummary
  compared: WeekSummary
  compareEnabled: boolean
}

export type CategoryOverrides = Record<string, Category>
