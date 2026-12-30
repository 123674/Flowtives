'use client'

import { Clock3, Flame, Sparkles, Trophy } from 'lucide-react'
import { FREE_TIME_CATEGORY, categoryColor, type MonthSummary, type Category } from '@/lib/analytics'
import { ANALYTICS_CATEGORY_TINTS } from '@/app/analytics/components/analytics/types'
import styles from '@/app/calendar/calendar.module.css'

function durationLabel(minutes: number) {
  const value = Math.round(minutes)
  const hours = Math.floor(value / 60)
  const mins = value % 60
  if (!hours) return `${mins}m`
  if (!mins) return `${hours}h`
  return `${hours}h ${String(mins).padStart(2, '0')}m`
}

function tiedDays(days: MonthSummary['days'], category: Category) {
  const positive = days.filter((day) => (day.minutesByCategory[category] ?? 0) > 0)
  const maximum = Math.max(0, ...positive.map((day) => day.minutesByCategory[category] ?? 0))
  if (maximum <= 0) return []
  return positive
    .filter((day) => (day.minutesByCategory[category] ?? 0) === maximum)
    .map((day) => day.date)
}


function mostRecentDay(dates: Date[]) {
  return [...dates].sort((a, b) => b.getTime() - a.getTime())[0] ?? null
}

export default function SummaryHighlights({ summary }: { summary: MonthSummary }) {
  const categories = summary.categories
    .filter((category) => category.toLowerCase() !== FREE_TIME_CATEGORY.toLowerCase())
    .filter((category) => (summary.minutesByCategory[category] ?? 0) > 0)
    .sort((a, b) => (summary.minutesByCategory[b] ?? 0) - (summary.minutesByCategory[a] ?? 0) || a.localeCompare(b))
  const meaningfulCategories = categories.filter((category) => category !== FREE_TIME_CATEGORY)
  const topCategoryMinutes = meaningfulCategories.length
    ? Math.max(...meaningfulCategories.map((category) => summary.minutesByCategory[category] ?? 0))
    : 0
  const topCategories = meaningfulCategories.filter((category) =>
    (summary.minutesByCategory[category] ?? 0) === topCategoryMinutes,
  )
  const busiestWithoutFree = summary.days.filter((day) =>
    meaningfulCategories.reduce((sum, category) => sum + (day.minutesByCategory[category] ?? 0), 0) > 0,
  )
  const busiestMeaningfulMaximum = busiestWithoutFree.length
    ? Math.max(...busiestWithoutFree.map((day) =>
      meaningfulCategories.reduce((sum, category) => sum + (day.minutesByCategory[category] ?? 0), 0),
    ))
    : 0
  const busiestMeaningfulDays = busiestWithoutFree
    .filter((day) =>
      meaningfulCategories.reduce((sum, category) => sum + (day.minutesByCategory[category] ?? 0), 0) === busiestMeaningfulMaximum,
    )
    .map((day) => day.date)
  const busiestMostRecent = mostRecentDay(busiestMeaningfulDays)
  const maxCategoryMinutes = Math.max(0, ...categories.map((category) => summary.minutesByCategory[category] ?? 0))
  const weeklyAverages = categories.map((category) => ({
    category,
    minutes: summary.countedDays ? summary.minutesByCategory[category] / summary.countedDays * 7 : 0,
  }))
  const maxWeeklyAverage = Math.max(0, ...weeklyAverages.map(({ minutes }) => minutes))
  const peakDays = meaningfulCategories.map((category) => {
    const tied = tiedDays(summary.days, category)
    const recent = mostRecentDay(tied)
    const minutes = recent
      ? summary.days.find((day) => day.date.getTime() === recent.getTime())?.minutesByCategory[category] ?? 0
      : 0
    return { category, recent, minutes, tiedCount: tied.length }
  }).filter((entry) => entry.minutes > 0)
    .sort((a, b) => b.minutes - a.minutes || a.category.localeCompare(b.category))
  const maxPeakMinutes = Math.max(0, ...peakDays.map(({ minutes }) => minutes))

  return (
    <>
      <section className={styles['an-kpis']} aria-label="Monthly highlights">
        <article className={`${styles['an-kpi']} ${styles['an-kpiFeaturedViolet']}`}>
          <div className={styles['an-kpiTop']}><h2>Top category</h2><span className={`${styles['an-kpiIcon']} ${styles['an-kpiIcon-violet']}`}><Trophy size={17} aria-hidden="true" /></span></div>
          <p className={styles['an-kpiValue']}>{topCategories.length ? topCategories.join(', ') : 'No plans yet'}</p>
          <p className={styles['an-kpiSub']}>{topCategories.length ? durationLabel(topCategoryMinutes) : 'No scheduled time yet'}</p>
        </article>
        <article className={`${styles['an-kpi']} ${styles['an-kpiFeaturedBlue']}`}>
          <div className={styles['an-kpiTop']}><h2>Busiest day overall</h2><span className={`${styles['an-kpiIcon']} ${styles['an-kpiIcon-coral']}`}><Flame size={17} aria-hidden="true" /></span></div>
          <p className={styles['an-kpiValue']}>{busiestMostRecent ? busiestMostRecent.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }) : 'No plans yet'}</p>
          <p className={styles['an-kpiSub']}>{busiestMeaningfulMaximum > 0 ? `${durationLabel(busiestMeaningfulMaximum)} excluding Free Time` : 'No scheduled time yet'}</p>
        </article>
        <article className={styles['an-kpi']}>
          <div className={styles['an-kpiTop']}><h2>Monthly total</h2><span className={`${styles['an-kpiIcon']} ${styles['an-kpiIcon-blue']}`}><Sparkles size={17} aria-hidden="true" /></span></div>
          <p className={styles['an-kpiValue']}>{durationLabel(summary.totalMinutes)}</p>
          <p className={styles['an-kpiSub']}>Planned time only</p>
        </article>
        <article className={styles['an-kpi']}>
          <div className={styles['an-kpiTop']}><h2>Free Time</h2><span className={`${styles['an-kpiIcon']} ${styles['an-kpiIcon-green']}`}><Clock3 size={17} aria-hidden="true" /></span></div>
          <p className={styles['an-kpiValue']}>{durationLabel(summary.freeTimeMinutes)}</p>
          <p className={styles['an-kpiSub']}>Unallotted 7:00–22:00 time</p>
        </article>
      </section>

      <div className={styles['an-chartGrid']}>
        <section className={`${styles['an-card']} ${styles['an-subjectCard']}`} aria-labelledby="summary-totals-heading">
          <div className={styles['an-sectionHead']}><div><h2 id="summary-totals-heading">Month by category</h2><p>Total time by category</p></div></div>
          <div className={styles['an-categoryList']}>
            {categories.map((category) => (
              <div className={`${styles['an-categoryRow']} ${styles['an-summaryTotalsRow']}`} key={category}>
                <span className={styles['an-categoryName']}><i style={{ backgroundColor: ANALYTICS_CATEGORY_TINTS[categoryColor(category)] }} />{category}</span>
                <span className={styles['an-categoryValue']}>{durationLabel(summary.minutesByCategory[category])}</span>
                <span className={styles['an-categoryShare']}>{summary.totalMinutes ? `${Math.round(summary.minutesByCategory[category] / summary.totalMinutes * 100)}%` : '0%'}</span>
                <span className={styles['an-summaryBar']} aria-label={`${category} total`}><i style={{ width: `${maxCategoryMinutes ? Math.max(1, summary.minutesByCategory[category] / maxCategoryMinutes * 100) : 0}%`, backgroundColor: ANALYTICS_CATEGORY_TINTS[categoryColor(category)] }} /></span>
              </div>
            ))}
            {categories.length === 0 && <p className={styles['an-categoryEmpty']}>Nothing planned this month yet.</p>}
          </div>
        </section>

        <section className={`${styles['an-card']} ${styles['an-timeCard']}`} aria-labelledby="summary-average-heading">
          <div className={styles['an-sectionHead']}><div><h2 id="summary-average-heading">Weekly averages</h2><p>Based on {summary.countedDays} counted days · Category total ÷ days × 7</p></div></div>
          <div className={styles['an-categoryList']}>
            {weeklyAverages.map(({ category, minutes }) => (
              <div className={styles['an-categoryRow']} key={category}>
                <span className={styles['an-categoryName']}><i style={{ backgroundColor: ANALYTICS_CATEGORY_TINTS[categoryColor(category)] }} />{category}</span>
                <span className={styles['an-categoryValue']}>{durationLabel(minutes)}</span>
                <span className={styles['an-summaryBar']} aria-label={`${category} weekly average`}><i style={{ width: `${maxWeeklyAverage ? Math.max(1, minutes / maxWeeklyAverage * 100) : 0}%`, backgroundColor: ANALYTICS_CATEGORY_TINTS[categoryColor(category)] }} /></span>
              </div>
            ))}
            {weeklyAverages.length === 0 && <p className={styles['an-categoryEmpty']}>No category averages to show yet.</p>}
          </div>
        </section>
      </div>

      <section className={`${styles['an-card']} ${styles['an-peakCard']}`} aria-labelledby="summary-peak-heading">
        <div className={styles['an-sectionHead']}><div><h2 id="summary-peak-heading">Peak day by category</h2><p>Hours on each category&apos;s heaviest day</p></div></div>
        {peakDays.length ? (
          <div className={styles['an-peakList']}>
            {peakDays.map(({ category, minutes, recent, tiedCount }) => (
              <div className={styles['an-peakRow']} key={category}>
                <div className={styles['an-peakName']}>
                  <strong><i style={{ backgroundColor: ANALYTICS_CATEGORY_TINTS[categoryColor(category)] }} />{category}</strong>
                  {recent && <small>{recent.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })}{tiedCount > 1 ? ` · +${tiedCount - 1} more days like this` : ''}</small>}
                </div>
                <div className={styles['an-peakTrack']} aria-label={`${category}: ${durationLabel(minutes)}`}>
                  <i style={{ width: `${maxPeakMinutes ? Math.max(0.5, minutes / maxPeakMinutes * 100) : 0}%`, backgroundColor: ANALYTICS_CATEGORY_TINTS[categoryColor(category)] }} />
                </div>
                <strong className={styles['an-peakValue']}>{durationLabel(minutes)}</strong>
              </div>
            ))}
          </div>
        ) : (
          <p className={styles['an-categoryEmpty']}>No category peaks to show for this month yet.</p>
        )}
      </section>
    </>
  )
}
