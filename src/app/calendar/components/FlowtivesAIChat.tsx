'use client'

import { useEffect, useRef, useState, type FormEvent } from 'react'
import { ArrowUp, FileUp, Sparkles, X } from 'lucide-react'
import { z } from 'zod'
import s from '../calendar.module.css'
import { toKey, type CalEvent, type CalendarChange } from '../lib'
import type { TimetableRange, TimetableSlot } from '@/lib/timetable'
import FormattedText from './FormattedText'

interface Msg {
  id: number
  role: 'ai' | 'user'
  text: string
  changes?: CalendarChange[]
  undoId?: string
}

const SUGGESTIONS = ['Plan my week', 'Find time to study', 'Organize my tasks', 'Make room for breaks']
const eventSchema = z.object({
  id: z.string().optional(),
  title: z.string(),
  date: z.string(),
  start: z.string(),
  end: z.string(),
  description: z.string(),
  color: z.enum(['lavender', 'mint', 'blue', 'peach']),
})
const savedEventSchema = eventSchema.extend({ id: z.string() })
const changeSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('create'), event: eventSchema }),
  z.object({ action: z.literal('update'), before: savedEventSchema, event: savedEventSchema }),
  z.object({ action: z.literal('delete'), before: savedEventSchema }),
])
const responseSchema = z.object({
  text: z.string().optional(),
  proposedChanges: z.array(changeSchema).optional(),
  error: z.string().optional(),
})
async function readJson(response: Response): Promise<unknown> {
  const raw = await response.text()
  if (!raw.trim()) throw new Error('The server closed the connection before replying. Please try again.')
  try {
    return JSON.parse(raw)
  } catch {
    throw new Error('The server returned an unexpected response. Please try again.')
  }
}

const timetableRangeSchema = z.object({
  effectiveFrom: z.string(),
  effectiveUntil: z.string(),
})
const uploadSchema = z.object({
  slots: z.array(z.object({
    weekday: z.number().int().min(0).max(6),
    title: z.string(),
    start: z.string(),
    end: z.string(),
    description: z.string(),
    color: z.enum(['lavender', 'mint', 'blue', 'peach']),
  })).optional(),
  range: timetableRangeSchema.optional(),
  error: z.string().optional(),
})

interface Props {
  open: boolean
  onOpen: () => void
  onClose: () => void
  events: CalEvent[]
  onApplyChanges: (changes: CalendarChange[]) => Promise<{ applied: number; error?: string }>
  onImport: (slots: TimetableSlot[], range?: TimetableRange) => Promise<string | null>
  onUndoImport: (groupId: string) => Promise<boolean>
}

export default function FlowtivesAIChat({ open, onOpen, onClose, events, onApplyChanges, onImport, onUndoImport }: Props) {
  const [msgs, setMsgs] = useState<Msg[]>([
    { id: 0, role: 'ai', text: 'Ask about your calendar, request multiple event changes, or upload a timetable.' },
  ])
  const [text, setText] = useState('')
  const [thinking, setThinking] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [applyingId, setApplyingId] = useState<number | null>(null)
  const logRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const nextId = useRef(1)

  useEffect(() => {
    if (logRef.current) logRef.current.scrollTop = logRef.current.scrollHeight
  }, [msgs, thinking, uploading])

  useEffect(() => {
    if (open) inputRef.current?.focus()
  }, [open])

  const send = async (raw: string) => {
    const value = raw.trim()
    if (!value || thinking || uploading) return
    const history = msgs.slice(-12).map((message) => ({
      role: message.role === 'ai' ? 'model' : 'user',
      text: message.text,
    }))
    setMsgs((m) => [...m, { id: nextId.current++, role: 'user', text: value }])
    setText('')
    setThinking(true)
    try {
      const response = await fetch('/api/ai', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: value,
          history,
          events,
          today: toKey(new Date()),
          timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        }),
      })
      const payload = await readJson(response)
      const result = responseSchema.safeParse(payload)
      if (!result.success) throw new Error('The AI service returned an invalid response.')
      if (result.data.error) throw new Error(result.data.error)
      if (!response.ok) throw new Error('The AI request failed.')
      const { text: reply, proposedChanges } = result.data
      if (typeof reply !== 'string' || !proposedChanges) {
        throw new Error('The AI service returned an incomplete response.')
      }

      setMsgs((m) => [
        ...m,
        {
          id: nextId.current++,
          role: 'ai',
          text: reply,
          ...(proposedChanges.length ? { changes: proposedChanges } : {}),
        },
      ])
    } catch (error) {
      const message = error instanceof Error ? error.message : 'The AI request failed. Please try again.'
      setMsgs((m) => [...m, { id: nextId.current++, role: 'ai', text: message }])
    } finally {
      setThinking(false)
    }
  }

  const applyChanges = async (messageId: number, changes: CalendarChange[]) => {
    if (applyingId !== null) return
    setApplyingId(messageId)
    try {
      const result = await onApplyChanges(changes)
      setMsgs((messages) => messages.map((message) => {
        if (message.id !== messageId) return message
        const summary = result.error
          ? `${result.applied} of ${changes.length} change${changes.length === 1 ? '' : 's'} applied. ${result.error}`
          : `Applied ${result.applied} calendar change${result.applied === 1 ? '' : 's'}.`
        return { ...message, text: `${message.text}\n\n${summary}`, changes: undefined }
      }))
    } catch (error) {
      const message = error instanceof Error ? error.message : 'The calendar changes could not be applied.'
      setMsgs((messages) => messages.map((item) =>
        item.id === messageId ? { ...item, text: `${item.text}\n\n${message}`, changes: undefined } : item,
      ))
    } finally {
      setApplyingId(null)
    }
  }

  const upload = async (file: File) => {
    if (thinking || uploading) return
    setUploading(true)
    setMsgs((m) => [...m, { id: nextId.current++, role: 'user', text: `Uploaded ${file.name}` }])
    try {
      const form = new FormData()
      form.append('file', file)
      const response = await fetch('/api/ai/timetable', { method: 'POST', body: form })
      const payload = await readJson(response)
      const result = uploadSchema.safeParse(payload)
      if (!result.success) throw new Error('The timetable response was invalid.')
      if (result.data.error) throw new Error(result.data.error)
      if (!response.ok) throw new Error('The timetable could not be read.')

      const slots = result.data.slots ?? []
      if (!slots.length) {
        setMsgs((m) => [...m, { id: nextId.current++, role: 'ai', text: "I couldn't find any classes in that timetable. Try a clearer PDF or image." }])
        return
      }

      const groupId = await onImport(slots, result.data.range)
      if (!groupId) throw new Error('The timetable could not be saved. Please try again.')
      const count = slots.length
      const repeatMessage = result.data.range
        ? `from ${result.data.range.effectiveFrom} through ${result.data.range.effectiveUntil}`
        : 'for the next 8 weeks'
      setMsgs((m) => [...m, {
        id: nextId.current++,
        role: 'ai',
        text: `**Timetable added.** I found ${count} weekly class${count === 1 ? '' : 'es'} and repeated ${count === 1 ? 'it' : 'them'} on the matching weekdays ${repeatMessage}.`,
        undoId: groupId,
      }])
    } catch (error) {
      const message = error instanceof Error ? error.message : 'The timetable could not be read.'
      setMsgs((m) => [...m, { id: nextId.current++, role: 'ai', text: message }])
    } finally {
      setUploading(false)
    }
  }

  const submit = (e: FormEvent) => {
    e.preventDefault()
    send(text)
  }

  return (
    <>
      {!open && (
        <button type="button" className={s.aiTab} onClick={onOpen} aria-label="Plan with Flowtives" aria-expanded="false" aria-controls="flowtives-ai">
          <Sparkles size={22} aria-hidden="true" />
          <span className={s.aiTip} aria-hidden="true">
            Plan with Flowtives
          </span>
        </button>
      )}
      <aside id="flowtives-ai" className={`${s.aiPanel} ${open ? s.aiPanelOpen : ''}`} aria-label="Plan with Flowtives" aria-hidden={!open}>
        <div className={s.aiHead}>
          <span className={s.aiTabIcon}>
            <Sparkles size={16} aria-hidden="true" />
          </span>
          <div className={s.aiHeadText}>
            <h2>Plan with Flowtives</h2>
            <small>Upload a timetable or add, update, and remove events</small>
          </div>
          <button type="button" className={s.iconBtn} aria-label="Close planner" onClick={onClose}>
            <X size={18} />
          </button>
        </div>

        <div className={s.aiLog} ref={logRef} role="log" aria-live="polite">
          {msgs.map((m) => (
            <div key={m.id} className={m.role === 'ai' ? s.aiBubble : s.userBubble}>
              {m.role === 'ai' ? <FormattedText text={m.text} /> : m.text}
              {m.changes && (
                <>
                  <ul className={s.aiList}>
                    {m.changes.map((change, index) => {
                      const event = change.action === 'delete' ? change.before : change.event
                      const verb = change.action === 'create' ? 'Add' : change.action === 'update' ? 'Update' : 'Delete'
                      return <li key={`${change.action}-${event.id ?? index}-${index}`}>{verb}: {event.title} — {event.date} {event.start}–{event.end}</li>
                    })}
                  </ul>
                  <button
                    type="button"
                    className={s.aiAction}
                    disabled={applyingId === m.id}
                    onClick={() => void applyChanges(m.id, m.changes!)}
                  >
                    {applyingId === m.id ? 'Applying changes…' : `Apply ${m.changes.length} calendar change${m.changes.length === 1 ? '' : 's'}`}
                  </button>
                </>
              )}
              {m.undoId && (
                <button
                  type="button"
                  className={s.aiUndo}
                  onClick={() => {
                    void onUndoImport(m.undoId!).then((removed) => {
                      if (removed) {
                        setMsgs((prev) => prev.map((item) => item.id === m.id ? { ...item, undoId: undefined } : item))
                      }
                    })
                  }}
                >
                  Undo import
                </button>
              )}
            </div>
          ))}
          {thinking && <div className={`${s.aiBubble} ${s.aiThinking}`} aria-label="Flowtives is typing"><i /><i /><i /></div>}
          {uploading && <div className={`${s.aiBubble} ${s.aiUploading}`}>Reading your timetable…</div>}
          {msgs.length === 1 && (
            <div className={s.chips}>
              {SUGGESTIONS.map((x) => (
                <button key={x} type="button" className={s.chip} onClick={() => send(x)}>
                  {x}
                </button>
              ))}
            </div>
          )}
        </div>

        <form className={s.aiForm} onSubmit={submit}>
          <label className={s.aiUpload} title="Upload a timetable (PDF or image)">
            <FileUp size={18} aria-hidden="true" />
            <span className={s.srOnly}>Upload a timetable PDF or image</span>
            <input
              type="file"
              aria-label="Upload a timetable PDF or image"
              accept="application/pdf,image/png,image/jpeg,image/webp,image/gif"
              disabled={uploading || thinking}
              onChange={(e) => {
                const file = e.currentTarget.files?.[0]
                e.currentTarget.value = ''
                if (file) void upload(file)
              }}
            />
          </label>
          <input ref={inputRef} type="text" aria-label="Message Flowtives" placeholder="Ask Flowtives to plan…" value={text} onChange={(e) => setText(e.target.value)} />
          <button type="submit" className={s.sendBtn} aria-label="Send message" disabled={!text.trim() || thinking || uploading}>
            <ArrowUp size={17} />
          </button>
        </form>
      </aside>
    </>
  )
}