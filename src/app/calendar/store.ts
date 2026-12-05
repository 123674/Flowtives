'use client'

import type { Unsubscribe, User } from 'firebase/auth'
import { z } from 'zod'
import type { CalEvent } from './lib'

const LEGACY_KEY = 'flowtives.calendar.events.v1'
const DEMO_IDS = new Set(['seed-1', 'seed-2', 'seed-3', 'seed-4', 'seed-5', 'seed-6'])
const EMPTY_EVENTS: CalEvent[] = []

const eventSchema = z.object({
  id: z.string().min(1).max(100),
  title: z.string().min(1).max(120),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  start: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
  end: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
  description: z.string().max(1000).default(''),
  color: z.enum(['lavender', 'mint', 'blue', 'peach']),
})
const eventsResponseSchema = z.object({ events: z.array(eventSchema).max(2000) })
const legacyEventsSchema = z.array(eventSchema).max(2000)

interface EventStoreSnapshot {
  events: CalEvent[]
  loading: boolean
  error: string | null
}

const SERVER_SNAPSHOT: EventStoreSnapshot = {
  events: EMPTY_EVENTS,
  loading: true,
  error: null,
}

let snapshot = SERVER_SNAPSHOT
let activeUserId: string | null = null
let currentUser: User | null = null
let authUnsubscribe: Unsubscribe | null = null
let authConnection: Promise<void> | null = null
let pendingWrite: Promise<void> = Promise.resolve()
const listeners = new Set<() => void>()

function publish(next: EventStoreSnapshot) {
  snapshot = next
  listeners.forEach((listener) => listener())
}

async function responsePayload(response: Response): Promise<unknown> {
  let payload: unknown
  try {
    payload = await response.json()
  } catch {
    throw new Error('The events service returned an invalid response.')
  }

  if (!response.ok) {
    const error = z.object({ error: z.string() }).safeParse(payload)
    throw new Error(error.success ? error.data.error : 'The events request failed.')
  }
  return payload
}

async function fetchEvents(user: User): Promise<CalEvent[]> {
  const token = await user.getIdToken()
  const response = await fetch('/api/events', {
    headers: { Authorization: `Bearer ${token}` },
    cache: 'no-store',
  })
  const payload = await responsePayload(response)
  const parsed = eventsResponseSchema.safeParse(payload)
  if (!parsed.success) throw new Error('The events service returned invalid event data.')
  return parsed.data.events
}

async function replaceEvents(user: User, events: CalEvent[]): Promise<void> {
  const token = await user.getIdToken()
  const response = await fetch('/api/events', {
    method: 'PUT',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ events }),
  })
  await responsePayload(response)
}

function readLegacyEvents(): { events: CalEvent[]; found: boolean } {
  const raw = window.localStorage.getItem(LEGACY_KEY)
  if (raw === null) return { events: [], found: false }

  let value: unknown
  try {
    value = JSON.parse(raw)
  } catch {
    throw new Error('Previously saved events could not be migrated because their browser data is invalid.')
  }

  const parsed = legacyEventsSchema.safeParse(value)
  if (!parsed.success) {
    throw new Error('Previously saved events could not be migrated because their data has an unexpected format.')
  }

  return {
    events: parsed.data.filter((event) => !DEMO_IDS.has(event.id)),
    found: true,
  }
}

async function migrateLegacyEvents(user: User, databaseEvents: CalEvent[]): Promise<CalEvent[]> {
  const legacy = readLegacyEvents()
  if (!legacy.found) return databaseEvents

  const knownIds = new Set(databaseEvents.map((event) => event.id))
  const missingEvents = legacy.events.filter((event) => !knownIds.has(event.id))
  const migratedEvents = [...databaseEvents, ...missingEvents]

  if (missingEvents.length) await replaceEvents(user, migratedEvents)
  window.localStorage.removeItem(LEGACY_KEY)
  return migratedEvents
}

async function loadEvents(user: User) {
  publish({ events: EMPTY_EVENTS, loading: true, error: null })
  try {
    const databaseEvents = await fetchEvents(user)
    if (activeUserId !== user.uid) return

    let events = databaseEvents
    let error: string | null = null
    try {
      events = await migrateLegacyEvents(user, databaseEvents)
    } catch (migrationError) {
      error = migrationError instanceof Error
        ? migrationError.message
        : 'Previously saved events could not be migrated.'
    }

    if (activeUserId === user.uid) publish({ events, loading: false, error })
  } catch (error) {
    if (activeUserId === user.uid) {
      publish({
        events: EMPTY_EVENTS,
        loading: false,
        error: error instanceof Error ? error.message : 'Events could not be loaded.',
      })
    }
  }
}

function connectAuth(): Promise<void> {
  if (authUnsubscribe) return Promise.resolve()
  if (authConnection) return authConnection

  authConnection = Promise.all([import('firebase/auth'), import('@/lib/firebase')])
    .then(([firebaseAuth, { getFirebaseAuth }]) => {
      if (!listeners.size) return
      const auth = getFirebaseAuth()
      authUnsubscribe = firebaseAuth.onAuthStateChanged(
        auth,
        (user) => {
          currentUser = user
          activeUserId = user?.uid ?? null
          if (user) {
            void loadEvents(user)
          } else {
            publish({ events: EMPTY_EVENTS, loading: false, error: null })
          }
        },
        (error) => {
          currentUser = null
          activeUserId = null
          publish({
            events: EMPTY_EVENTS,
            loading: false,
            error: error.message || 'Firebase authentication could not be loaded.',
          })
        },
      )
    })
    .catch((error: unknown) => {
      publish({
        events: EMPTY_EVENTS,
        loading: false,
        error: error instanceof Error ? error.message : 'Firebase authentication could not be loaded.',
      })
    })
    .finally(() => {
      authConnection = null
      if (listeners.size && !authUnsubscribe && !snapshot.error) void connectAuth()
    })

  return authConnection
}

export const eventStore = {
  subscribe(callback: () => void) {
    listeners.add(callback)
    if (!authUnsubscribe) {
      activeUserId = null
      publish(SERVER_SNAPSHOT)
    }
    connectAuth()
    return () => {
      listeners.delete(callback)
      if (listeners.size === 0) {
        authUnsubscribe?.()
        authUnsubscribe = null
        currentUser = null
        activeUserId = null
        publish(SERVER_SNAPSHOT)
      }
    }
  },
  getSnapshot(): EventStoreSnapshot {
    return snapshot
  },
  getServerSnapshot: (): EventStoreSnapshot => SERVER_SNAPSHOT,
  set(next: CalEvent[]): Promise<boolean> {
    const user = currentUser
    if (!user || activeUserId !== user.uid) {
      publish({ ...snapshot, error: 'Sign in before saving calendar events.' })
      return Promise.resolve(false)
    }

    publish({ ...snapshot, events: next, error: null })
    const write = pendingWrite.then(async () => {
      if (activeUserId !== user.uid || currentUser?.uid !== user.uid) {
        throw new Error('Your account changed before the events could be saved.')
      }
      await replaceEvents(user, next)
    })
    pendingWrite = write.then(() => undefined, () => undefined)
    return write.then(
      () => {
        if (activeUserId === user.uid) publish({ ...snapshot, error: null })
        return true
      },
      (error: unknown) => {
        if (activeUserId === user.uid) {
          publish({
            ...snapshot,
            error: error instanceof Error ? error.message : 'Events could not be saved to the database.',
          })
        }
        return false
      },
    )
  },
}

/* Minute-resolution clock. Server snapshot is 0 so first paint matches SSR. */
export const clock = {
  subscribe(callback: () => void) {
    const id = window.setInterval(callback, 20000)
    return () => window.clearInterval(id)
  },
  getSnapshot: () => Math.floor(Date.now() / 60000) * 60000,
  getServerSnapshot: () => 0,
}
