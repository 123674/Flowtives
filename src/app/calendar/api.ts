import type { User as FirebaseUser } from 'firebase/auth'
import { toKey, type CalEvent, type Draft, type EventColor } from './lib'

const API_URL = process.env.NEXT_PUBLIC_FASTAPI_URL || '/api/backend'

interface ApiEvent {
  id: string
  title: string
  description: string | null
  color: string
  userId: string
  startTime: string
  endTime: string
}

const p2 = (n: number) => String(n).padStart(2, '0')

function toCalEvent(row: ApiEvent): CalEvent {
  const startD = new Date(row.startTime)
  const endD = new Date(row.endTime)
  return {
    id: row.id,
    title: row.title,
    date: toKey(startD),
    start: `${p2(startD.getHours())}:${p2(startD.getMinutes())}`,
    end: `${p2(endD.getHours())}:${p2(endD.getMinutes())}`,
    description: row.description ?? '',
    color: (['lavender', 'mint', 'blue', 'peach'].includes(row.color) ? row.color : 'lavender') as EventColor,
  }
}

function toPayload(ev: Pick<Draft, 'title' | 'description' | 'color' | 'date' | 'start' | 'end'>) {
  return {
    title: ev.title,
    description: ev.description || null,
    color: ev.color,
    startTime: new Date(`${ev.date}T${ev.start}:00`).toISOString(),
    endTime: new Date(`${ev.date}T${ev.end}:00`).toISOString(),
  }
}

async function authHeaders(user: FirebaseUser): Promise<HeadersInit> {
  const token = await user.getIdToken()
  return {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token}`,
  }
}

export async function fetchEvents(user: FirebaseUser): Promise<CalEvent[]> {
  const res = await fetch(`${API_URL}/events`, {
    headers: await authHeaders(user),
  })
  if (!res.ok) throw new Error(`Failed to load events (${res.status}): ${await res.text()}`)
  const rows: ApiEvent[] = await res.json()
  return rows.map(toCalEvent)
}

export async function createEventApi(user: FirebaseUser, draft: Draft): Promise<CalEvent> {
  const res = await fetch(`${API_URL}/events`, {
    method: 'POST',
    headers: await authHeaders(user),
    body: JSON.stringify(toPayload(draft)),
  })
  if (!res.ok) throw new Error(`Failed to create event (${res.status}): ${await res.text()}`)
  const row: ApiEvent = await res.json()
  return toCalEvent(row)
}

export async function createEventsApi(user: FirebaseUser, drafts: Draft[]): Promise<CalEvent[]> {
  const res = await fetch(`${API_URL}/events/bulk`, {
    method: 'POST',
    headers: await authHeaders(user),
    body: JSON.stringify({ events: drafts.map(toPayload) }),
  })
  if (!res.ok) throw new Error(`Failed to create timetable events (${res.status}): ${await res.text()}`)
  const rows: ApiEvent[] = await res.json()
  return rows.map(toCalEvent)
}

export async function updateEventApi(user: FirebaseUser, ev: CalEvent): Promise<CalEvent> {
  const res = await fetch(`${API_URL}/events/${encodeURIComponent(ev.id)}`, {
    method: 'PUT',
    headers: await authHeaders(user),
    body: JSON.stringify(toPayload(ev)),
  })
  if (!res.ok) throw new Error(`Failed to update event (${res.status}): ${await res.text()}`)
  const row: ApiEvent = await res.json()
  return toCalEvent(row)
}

export async function deleteEventApi(user: FirebaseUser, eventId: string): Promise<void> {
  const res = await fetch(`${API_URL}/events/${encodeURIComponent(eventId)}`, {
    method: 'DELETE',
    headers: await authHeaders(user),
  })
  if (!res.ok) throw new Error(`Failed to delete event (${res.status}): ${await res.text()}`)
}

export async function deleteEventsApi(user: FirebaseUser, eventIds: string[]): Promise<string[]> {
  const res = await fetch(`${API_URL}/events/bulk`, {
    method: 'DELETE',
    headers: await authHeaders(user),
    body: JSON.stringify({ ids: eventIds }),
  })
  if (!res.ok) throw new Error(`Failed to delete timetable events (${res.status}): ${await res.text()}`)
  const result: { deleted: string[] } = await res.json()
  return result.deleted
}
