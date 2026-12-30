'use client'

import { useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import { useRouter } from 'next/navigation'
import { onAuthStateChanged } from 'firebase/auth'
import { auth } from '@/lib/firebase'
import { collectAnalyticsCategories, summariseMonth, type AnalyticsEvent } from '@/lib/analytics'
import { fetchEvents } from '@/app/calendar/api'
import { toKey, type CalEvent } from '@/app/calendar/lib'
import styles from '@/app/calendar/calendar.module.css'
import SummaryHeader from './SummaryHeader'
import SummaryHighlights from './SummaryHighlights'

function parseMonth(value: string | null): Date | null {
  if (!value || !/^\d{4}-\d{2}$/.test(value)) return null
  const [year, month] = value.split('-').map(Number)
  const date = new Date(year, month - 1, 1)
  return date.getFullYear() === year && date.getMonth() === month - 1 ? date : null
}

function subscribeUrl(callback: () => void) {
  window.addEventListener('popstate', callback)
  window.addEventListener('flowtives-urlchange', callback)
  return () => {
    window.removeEventListener('popstate', callback)
    window.removeEventListener('flowtives-urlchange', callback)
  }
}

function getUrlSnapshot() {
  return window.location.search
}

export default function SummaryPage() {
  const [events, setEvents] = useState<CalEvent[]>([])
  const [ready, setReady] = useState(false)
  const router = useRouter()
  const search = useSyncExternalStore(subscribeUrl, getUrlSnapshot, () => null)

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (!user || (!user.emailVerified && !user.providerData.some((provider) => provider.providerId === 'google.com'))) {
        setReady(false)
        router.replace('/signin')
        return
      }
      try {
        setEvents(await fetchEvents(user))
      } catch (error) {
        console.warn('Could not load monthly summary events.', error)
        setEvents([])
      } finally {
        setReady(true)
      }
    })
    return () => unsubscribe()
  }, [router])

  const month = useMemo(() => {
    if (search === null) return null
    const params = new URLSearchParams(search)
    const now = new Date()
    return parseMonth(params.get('month')) ?? new Date(now.getFullYear(), now.getMonth(), 1)
  }, [search])

  const categories = useMemo(
    () => collectAnalyticsCategories(events as AnalyticsEvent[]),
    [events],
  )
  const summary = useMemo(
    () => month ? summariseMonth(events as AnalyticsEvent[], month, undefined, categories) : null,
    [month, events, categories],
  )

  const saveMonth = (next: Date) => {
    window.history.pushState(null, '', `/summary?month=${toKey(next).slice(0, 7)}`)
    window.dispatchEvent(new Event('flowtives-urlchange'))
  }

  if (search === null || !ready || !month || !summary) {
    return <main className={`${styles['an-root']} ${styles['an-loading']}`} aria-busy="true" aria-label="Loading monthly summary" />
  }

  return (
    <main className={`${styles['an-root']} flowtives-calendar`}>
      <SummaryHeader
        month={month}
        onMonthChange={saveMonth}
        onCurrentMonth={() => saveMonth(new Date(new Date().getFullYear(), new Date().getMonth(), 1))}
      />
      {summary.countedDays === 0 ? (
        <section className={styles['an-empty']} aria-labelledby="summary-empty-heading">
          <h2 id="summary-empty-heading">No counted time in this month yet.</h2>
          <p>Past months will show their completed days. Choose another month to look back.</p>
        </section>
      ) : (
        <SummaryHighlights summary={summary} />
      )}
      <footer className={styles['an-footer']}>
        Monthly analytics use planned calendar events and calculated Free Time. Free Time covers unallotted 7:00–22:00 time only through today, and is never written to the calendar.
      </footer>
    </main>
  )
}
