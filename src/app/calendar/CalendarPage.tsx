'use client'

import { useState, useSyncExternalStore } from 'react'
import s from './calendar.module.css'
import CalendarSidebar from './components/CalendarSidebar'
import CalendarToolbar from './components/CalendarToolbar'
import EventDetails from './components/EventDetails'
import EventModal from './components/EventModal'
import FlowtivesAIChat from './components/FlowtivesAIChat'
import WeekGrid from './components/WeekGrid'
import { addDays, fromKey, fromMin, startOfDay, startOfWeek, toKey, toMin, type CalEvent, type CalendarChange, type Draft } from './lib'
import { clock, eventStore } from './store'
import type { TimetableRange, TimetableSlot } from '@/lib/timetable'

type Modal = { kind: 'form'; draft: Draft } | { kind: 'view'; id: string } | null

export default function CalendarPage() {
  const nowTs = useSyncExternalStore(clock.subscribe, clock.getSnapshot, clock.getServerSnapshot)
  const eventState = useSyncExternalStore(eventStore.subscribe, eventStore.getSnapshot, eventStore.getServerSnapshot)
  const { events } = eventState
  const [selected, setSelected] = useState<Date | null>(null)
  const [modal, setModal] = useState<Modal>(null)
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [chatOpen, setChatOpen] = useState(false)
  const [focusReq, setFocusReq] = useState<{ minutes: number; n: number } | null>(null)
  const [highlightId, setHighlightId] = useState<string | null>(null)

  // First paint matches the server (no clock yet); the real calendar appears on hydration.
  if (!nowTs) return <div className={`${s.root} flowtives-calendar`} aria-busy="true" />
  if (eventState.loading) {
    return (
      <div className={`${s.root} flowtives-calendar`} aria-busy="true">
        <p role="status">Loading your saved events…</p>
      </div>
    )
  }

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

  const upsert = async (ev: CalEvent) => {
    const exists = events.some((e) => e.id === ev.id)
    return eventStore.set(exists ? events.map((e) => (e.id === ev.id ? ev : e)) : [...events, ev])
  }

  const save = async (ev: CalEvent) => {
    if (!await upsert(ev)) return
    setSelected(fromKey(ev.date))
    setFocusReq((p) => ({ minutes: toMin(ev.start), n: (p?.n ?? 0) + 1 }))
    setModal(null)
  }

  const remove = async (id: string) => {
    if (await eventStore.set(events.filter((e) => e.id !== id))) setModal(null)
  }

  const pick = (ev: CalEvent) => {
    setSelected(fromKey(ev.date))
    setFocusReq((p) => ({ minutes: toMin(ev.start), n: (p?.n ?? 0) + 1 }))
    setHighlightId(ev.id)
    window.setTimeout(() => setHighlightId(null), 2600)
  }

  const applyChanges = async (changes: CalendarChange[]) => {
    let next = [...events]
    for (const change of changes) {
      if (change.action === 'create') {
        next.push({
          ...change.event,
          id: change.event.id ?? (typeof crypto !== 'undefined' && 'randomUUID' in crypto
            ? crypto.randomUUID()
            : String(Math.random()).slice(2)),
        })
        continue
      }

      const current = next.find((event) => event.id === change.before.id)
      const unchanged = current && Object.keys(change.before).every((key) =>
        current[key as keyof CalEvent] === change.before[key as keyof CalEvent],
      )
      if (!unchanged) {
        return { applied: 0, error: `"${change.before.title}" changed since this proposal. Ask Flowtives to review the calendar again.` }
      }
      next = change.action === 'update'
        ? next.map((event) => event.id === change.event.id ? change.event : event)
        : next.filter((event) => event.id !== change.before.id)
    }

    if (!await eventStore.set(next)) {
      return { applied: 0, error: 'The calendar could not save these changes.' }
    }
    return { applied: changes.length }
  }

  // Store concrete weekly occurrences so they work with the existing week grid and AI tools.
  const importTimetable = async (slots: TimetableSlot[], range?: TimetableRange): Promise<string | null> => {
    const groupId = `timetable-${Date.now()}`
    const weekStart = startOfWeek(today)
    const firstDate = range?.effectiveFrom && range.effectiveFrom > toKey(today) ? range.effectiveFrom : toKey(today)
    const lastDate = range?.effectiveUntil ?? toKey(addDays(weekStart, 55))
    const created: CalEvent[] = []

    for (let date = fromKey(firstDate); toKey(date) <= lastDate; date = addDays(date, 1)) {
      const dateKey = toKey(date)
      slots.forEach((slot, index) => {
        if (date.getDay() !== slot.weekday) return
        created.push({
          id: `${groupId}-${index}-${dateKey}`,
          title: slot.title,
          date: dateKey,
          start: slot.start,
          end: slot.end,
          description: slot.description,
          color: slot.color,
        })
      })
    }

    const saved = await eventStore.set([...events.filter((e) => !e.id.startsWith('timetable-')), ...created])
    if (!saved) return null
    setSelected(startOfWeek(fromKey(firstDate)))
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
        onMenu={() => setSidebarOpen(true)}
        onToday={() => setSelected(today)}
        onShift={(w) => setSelected(addDays(current, w * 7))}
        onPick={pick}
      />
      {eventState.error && <p className={s.error} role="alert">{eventState.error}</p>}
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
        onApplyChanges={applyChanges}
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
