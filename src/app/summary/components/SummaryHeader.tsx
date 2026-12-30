'use client'

import { ChevronLeft, ChevronRight } from 'lucide-react'
import Link from 'next/link'
import { startOfWeek, toKey } from '@/app/calendar/lib'
import styles from '@/app/calendar/calendar.module.css'

interface Props {
  month: Date
  onMonthChange: (month: Date) => void
  onCurrentMonth: () => void
}

function monthLabel(month: Date) {
  return month.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })
}

export default function SummaryHeader({ month, onMonthChange, onCurrentMonth }: Props) {
  const previous = new Date(month.getFullYear(), month.getMonth() - 1, 1)
  const next = new Date(month.getFullYear(), month.getMonth() + 1, 1)
  const now = new Date()
  const isFuture = next.getTime() > new Date(now.getFullYear(), now.getMonth(), 1).getTime()
  const week = startOfWeek(new Date(month.getFullYear(), month.getMonth(), 1))

  return (
    <>
      <header className={`${styles.toolbar} ${styles['an-topbar']}`}>
        <Link href="/" className={styles.wordmark} aria-label="Flowtives home">Flowtives</Link>
        <nav className={styles.pageNav} aria-label="Main navigation">
          <Link href={`/calendar?week=${toKey(week)}`}>Calendar</Link>
          <Link href={`/analytics?week=${toKey(week)}`}>Analytics</Link>
          <span aria-current="page">Monthly Summary</span>
        </nav>
      </header>
      <header className={styles['an-header']}>
        <div className={styles['an-heading']}>
          <h1>Your month, wrapped.</h1>
        </div>
        <nav className={styles['an-weekNav']} aria-label="Monthly summary navigation">
          <button type="button" className={styles['an-iconBtn']} aria-label="Previous month" onClick={() => onMonthChange(previous)}>
            <ChevronLeft size={18} />
          </button>
          <span className={styles['an-dateRange']} aria-live="polite">{monthLabel(month)}</span>
          <button type="button" className={styles['an-iconBtn']} aria-label="Next month" disabled={isFuture} onClick={() => onMonthChange(next)}>
            <ChevronRight size={18} />
          </button>
          <button type="button" className={styles['an-today']} onClick={onCurrentMonth}>This month</button>
        </nav>
      </header>
    </>
  )
}
