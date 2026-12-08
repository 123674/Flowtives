'use client'

import { useEffect, useState, useSyncExternalStore } from 'react'
import { useRouter } from 'next/navigation'
import { onAuthStateChanged, type User as FirebaseUser } from 'firebase/auth'
import { auth } from '@/lib/firebase'
import s from './calendar.module.css'
import CalendarSidebar from './components/CalendarSidebar'
import CalendarToolbar from './components/CalendarToolbar'
import EventDetails from './components/EventDetails'
import EventModal from './components/EventModal'
import FlowtivesAIChat from './components/FlowtivesAIChat'
import WeekGrid from './components/WeekGrid'
import { addDays, fromKey, fromMin, startOfDay, startOfWeek, toKey, toMin, type CalEvent, type Draft } from './lib'
import { clock, eventStore } from './store'
import type { TimetableSlot } from '@/lib/timetable'
import { createEventApi, deleteEventApi, fetchEvents, updateEventApi } from './api'

type Modal = { kind: 'form'; draft: Draft } | { kind: 'view'; id: string } | null

export default function CalendarPage() {
  const nowTs = useSyncExternalStore(clock.subscribe, clock.getSnapshot, clock.getServerSnapshot)
  const [events, setEvents] = useState<CalEvent[]>([])
  const [selected, setSelected] = useState<Date | null>(null)
  const [modal, setModal] = useState<Modal>(null)
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [chatOpen, setChatOpen] = useState(false)
  const [focusReq, setFocusReq] = useState<{ minutes: number; n: number } | null>(null)
  const [highlightId, setHighlightId] = useState<string | null>(null)
  const [user, setUser] = useState<FirebaseUser | null>(null)
  const [authChecked, setAuthChecked] = useState(false)
  const router = useRouter()

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (currentUser: FirebaseUser | null) => {
      if (currentUser && (currentUser.emailVerified || currentUser.providerData.some((p) => p.providerId === 'google.com'))) {
        setUser(currentUser)
        setAuthChecked(true)

        const cacheKey = `flowtives.calendar.events.v1.${currentUser.uid}`
        try {
          const cached = localStorage.getItem(cacheKey)
          if (cached) setEvents(JSON.parse(cached))
        } catch {
          /* ignore cache read error */
        }

        try {
          const loaded = await fetchEvents(currentUser)
          setEvents(loaded)
          try {
            localStorage.setItem(cacheKey, JSON.stringify(loaded))
          } catch {
            /* ignore cache write error */
          }
        } catch (err) {
          console.warn('Could not load events from FastAPI:', err)
        }
      } else {
        setUser(null)
        setEvents([])
        setAuthChecked(true)
        router.replace('/signin')
      }
    })
    return () => unsubscribe()
  }, [router])

  // First paint matches the server (no clock yet); also wait for auth check before showing calendar.
  if (!nowTs || !authChecked || !user) return <div className={`${s.root} flowtives-calendar`} aria-busy="true" />

  const today = startOfDay(new Date(nowTs))
  const current = selected ?? today
  const weekStart = startOfWeek(current)

  const blankDraft = (date: string, start: string, end: string): Draft => ({ title: '', date, start, end, description: '', color: 'lavender' })

  const defaultDraft = (): Draft => {
    const isToday = toKey(current) === toKey(today)
    const now = new Date(nowTs)
    const st = isToday ? Math.min((now.getHours() + 1) * 60, 22 * 60) : 9 * 60
    return blankDraft(toKey(current), fromMin(st), fromMin(st + 60))
  }

  const updateCachedEvents = (uid: string, next: CalEvent[]) => {
    try {
      localStorage.setItem(`flowtives.calendar.events.v1.${uid}`, JSON.stringify(next))
    } catch {
      /* ignore cache write error */
    }
  }

  const save = async (ev: CalEvent) => {
    if (!user) return
    const exists = events.some((e) => e.id === ev.id)
    try {
      const saved = exists ? await updateEventApi(user, ev) : await createEventApi(user, ev)
      setEvents((prev) => {
        const next = exists ? prev.map((e) => (e.id === ev.id ? saved : e)) : [...prev, saved]
        updateCachedEvents(user.uid, next)
        return next
      })
      setSelected(fromKey(saved.date))
      setFocusReq((p) => ({ minutes: toMin(saved.start), n: (p?.n ?? 0) + 1 }))
      setModal(null)
    } catch (err) {
      console.error('Failed to save event:', err)
    }
  }

  const remove = async (id: string) => {
    if (!user) return
    try {
      await deleteEventApi(user, id)
      setEvents((prev) => {
        const next = prev.filter((e) => e.id !== id)
        updateCachedEvents(user.uid, next)
        return next
      })
      setModal(null)
    } catch (err) {
      console.error('Failed to delete event:', err)
    }
  }

  const pick = (ev: CalEvent) => {
    setSelected(fromKey(ev.date))
    setFocusReq((p) => ({ minutes: toMin(ev.start), n: (p?.n ?? 0) + 1 }))
    setHighlightId(ev.id)
    window.setTimeout(() => setHighlightId(null), 2600)
  }

  const importTimetable = async (slots: TimetableSlot[]): Promise<string | null> => {
    const groupId = `timetable-${Date.now()}`
    const weekStart = startOfWeek(today)
    const todayKey = toKey(today)
    const created: CalEvent[] = []

    slots.forEach((slot, index) => {
      for (let week = 0; week < 8; week += 1) {
        const date = toKey(addDays(weekStart, week * 7 + slot.weekday))
        if (date < todayKey) continue
        created.push({
          id: `${groupId}-${index}-${week}`,
          title: slot.title,
          date,
          start: slot.start,
          end: slot.end,
          description: slot.description,
          color: slot.color,
        })
      }
    })

    const saved = await eventStore.set([...events.filter((e) => !e.id.startsWith('timetable-')), ...created])
    if (!saved) return null
    setSelected(weekStart)
    return groupId
  }

  const undoImport = (groupId: string) => {
    return eventStore.set(events.filter((e) => !e.id.startsWith(`${groupId}-`)))
  }

  const viewing = modal?.kind === 'view' ? events.find((e) => e.id === modal.id) : undefined

  return (
    <div className={`${s.root} flowtives-calendar`}>
      <CalendarToolbar
        weekStart={weekStart}
        events={events}
        user={user}
        onMenu={() => setSidebarOpen(true)}
        onToday={() => setSelected(today)}
        onShift={(w) => setSelected(addDays(current, w * 7))}
        onPick={pick}
      />
      {/* {eventState.error && <p className={s.error} role="alert">{eventState.error}</p>} */}
      <div className={s.body}>
        <CalendarSidebar
          open={sidebarOpen}
          selected={current}
          today={today}
          events={events}
          onClose={() => setSidebarOpen(false)}
          onCreate={() => {
            setSidebarOpen(false)
            setModal({ kind: 'form', draft: defaultDraft() })
          }}
          onSelect={(d) => {
            setSelected(d)
            setSidebarOpen(false)
          }}
        />
        <main className={s.main}>
          <div className={s.gridCard}>
            <WeekGrid
              weekStart={weekStart}
              today={today}
              nowTs={nowTs}
              events={events}
              highlightId={highlightId}
              focusReq={focusReq}
              onCreate={(date, start, end) => setModal({ kind: 'form', draft: blankDraft(date, start, end) })}
              onOpen={(id) => setModal({ kind: 'view', id })}
            />
          </div>
        </main>
      </div>

      <FlowtivesAIChat
        open={chatOpen}
        onOpen={() => setChatOpen(true)}
        onClose={() => setChatOpen(false)}
        events={events}
        onSuggest={(d) => setModal({ kind: 'form', draft: { ...blankDraft(d.date, d.start, d.end), title: d.title, color: 'mint' } })}
        onImport={importTimetable}
        onUndoImport={undoImport}
      />

      {modal?.kind === 'form' && (
        <EventModal
          key={modal.draft.id ?? 'new'}
          initial={modal.draft}
          onSave={save}
          onDelete={modal.draft.id ? () => remove(modal.draft.id!) : undefined}
          onClose={() => setModal(null)}
        />
      )}
      {viewing && (
        <EventDetails
          event={viewing}
          onClose={() => setModal(null)}
          onEdit={() => setModal({ kind: 'form', draft: viewing })}
          onDelete={() => remove(viewing.id)}
        />
      )}
    </div>
  )
}

