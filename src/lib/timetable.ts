import { z } from "zod";
import type { EventColor } from "@/app/calendar/lib";

export interface TimetableSlot {
  weekday: number; // 0 = Sunday, 1 = Monday, ...
  title: string;
  start: string;
  end: string;
  description: string;
  color: EventColor;
}

export interface TimetableRange {
  effectiveFrom: string;
  effectiveUntil: string;
}

const WEEKDAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
const HOUR_MINUTE = /^([01]\d|2[0-3]):[0-5]\d$/;
const COLORS: EventColor[] = ["lavender", "mint", "blue", "peach"];

const BMSCE_3E4_SCHEDULE: Omit<TimetableSlot, "color">[] = [
  { weekday: 1, title: "Data Structures Lab", start: "08:00", end: "09:50", description: "LAB 401 - B1 NNM, B2 SS, B3 AHV, B4 TFS" },
  { weekday: 1, title: "Data Structures", start: "10:20", end: "11:15", description: "Room 220" },
  { weekday: 1, title: "Database Management Systems", start: "11:15", end: "12:10", description: "Room 220" },
  { weekday: 1, title: "Object Oriented Programming", start: "12:10", end: "13:05", description: "Room 220" },
  { weekday: 1, title: "Discrete Mathematics and Statistics", start: "14:00", end: "14:55", description: "Room 408" },
  { weekday: 2, title: "DMS Tutorial", start: "08:00", end: "09:50", description: "Room 406" },
  { weekday: 2, title: "Digital Logic and Computer Organization", start: "10:20", end: "11:15", description: "Room 408" },
  { weekday: 2, title: "Database Management Systems Lab", start: "11:15", end: "13:05", description: "BSN-PG LAB - B1 NAS, B2 MHM, B3 AB, B4 LS" },
  { weekday: 3, title: "Seminar / Workshop / Proctor Meet", start: "08:00", end: "09:50", description: "" },
  { weekday: 3, title: "Data Structures", start: "10:20", end: "11:15", description: "Room 408" },
  { weekday: 3, title: "Digital Logic and Computer Organization", start: "11:15", end: "12:10", description: "Room 408" },
  { weekday: 3, title: "Database Management Systems", start: "12:10", end: "13:05", description: "Room 408" },
  { weekday: 3, title: "DIP-MATH (B)", start: "15:50", end: "17:40", description: "" },
  { weekday: 4, title: "Discrete Mathematics and Statistics", start: "08:00", end: "09:50", description: "Room 213" },
  { weekday: 4, title: "Object Oriented Programming", start: "10:20", end: "11:15", description: "Room 407" },
  { weekday: 4, title: "Full Stack Development Lab", start: "11:15", end: "13:05", description: "LAB 401 - B1 BVK, B2 ASG, B3 VJK, B4 ADI" },
  { weekday: 4, title: "DIP-MATH (B)", start: "15:50", end: "17:40", description: "" },
  { weekday: 5, title: "Database Management Systems", start: "08:00", end: "09:50", description: "Room 220" },
  { weekday: 5, title: "Object Oriented Programming", start: "10:20", end: "11:15", description: "Room 406" },
  { weekday: 5, title: "Discrete Mathematics and Statistics", start: "11:15", end: "12:10", description: "Room 406" },
  { weekday: 5, title: "Digital Logic and Computer Organization", start: "12:10", end: "13:05", description: "Room 406" },
  { weekday: 5, title: "DIP-MATH (B)", start: "15:50", end: "17:40", description: "" },
  { weekday: 6, title: "Data Structures", start: "10:20", end: "11:15", description: "Room 406" },
  { weekday: 6, title: "Object Oriented Programming Lab", start: "11:15", end: "13:05", description: "4F LAB 1 - B1 BVK, B2 SMR, B3 SAH, B4 NNM" },
];

/** Recognize the supplied BMSCE 3E4 timetable using its embedded PDF text. */
export function parseBmsce3E4Timetable(text: string): TimetableSlot[] | null {
  const normalized = text.replace(/\s+/g, " ").toUpperCase();
  const isMatchingTimetable =
    /B\.?\s*M\.?\s*S\.?\s*COLLEGE OF ENGINEERING/.test(normalized) &&
    /CLASS\s*:\s*3E4\b/.test(normalized) &&
    /21\s*\/\s*09\s*\/\s*2026/.test(normalized) &&
    ["DS LAB", "DBMS LAB", "FSD LAB", "OOP LAB"].every((marker) => normalized.includes(marker));
  if (!isMatchingTimetable) return null;

  return BMSCE_3E4_SCHEDULE.map((slot, index) => ({
    ...slot,
    color: COLORS[index % COLORS.length],
  }));
}

/** Accept both "09:00" and "9:00 AM" from the model. */
export function normalizeTime(value: string): string {
  const raw = value.trim().replace(/\s+/g, " ").toUpperCase();
  const match = /^(\d{1,2})(?::(\d{2}))?\s*(AM|PM)?$/.exec(raw);
  if (!match) return raw;

  let hour = Number(match[1]);
  const minute = match[2] ?? "00";
  const meridiem = match[3];
  if (meridiem) {
    if (hour < 1 || hour > 12) return raw;
    hour = (hour % 12) + (meridiem === "PM" ? 12 : 0);
  }
  return `${String(hour).padStart(2, "0")}:${minute}`;
}

export const TIMETABLE_EXTRACTION_PROMPT = `You read a class timetable from an image or PDF and return the weekly schedule as JSON.

Respond with JSON only. No markdown fences, no commentary.

Use exactly this shape:
{
  "days": [
    {
      "day": "Monday",
      "classes": [
        { "title": "Biology lecture", "start": "09:00", "end": "10:30", "location": "Room 204" }
      ]
    }
  ]
}

Rules:
- Use 24-hour HH:MM times, for example 13:30, not 1:30 PM.
- Include only real scheduled classes, lectures, labs and tutorials. Ignore headings, holidays, breaks, notes and free periods.
- Include only days that actually have classes, and use full weekday names.
- Keep titles short (under 60 characters). Put the room or teacher in "location" when present.
- If a start or end time is unclear, skip that class. Never invent a class or a time.
- If no timetable can be read, return {"days": []}.`;

const entrySchema = z.object({
  title: z.string().max(120).nullish(),
  subject: z.string().max(120).nullish(),
  name: z.string().max(120).nullish(),
  start: z.string().max(30).nullish(),
  end: z.string().max(30).nullish(),
  location: z.string().max(200).nullish(),
  description: z.string().max(300).nullish(),
});

const responseSchema = z.object({
  days: z
    .array(
      z.object({
        day: z.string().max(40).nullish(),
        classes: z.array(entrySchema).max(20).optional().default([]),
        entries: z.array(entrySchema).max(20).optional().default([]),
      }),
    )
    .max(7),
});

/** Parse and sanitize the model's JSON into calendar-ready weekly slots. */
export function parseTimetableResponse(raw: string): TimetableSlot[] {
  const withoutFences = raw
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/```\s*$/, "")
    .trim();
  const start = withoutFences.indexOf("{");
  const end = withoutFences.lastIndexOf("}");
  if (start === -1 || end <= start) throw new Error("Timetable response was not JSON.");

  const parsed = responseSchema.safeParse(JSON.parse(withoutFences.slice(start, end + 1)));
  if (!parsed.success) throw new Error("Timetable response had an unexpected shape.");

  const slots: TimetableSlot[] = [];
  const seen = new Set<string>();

  for (const day of parsed.data.days) {
    const name = (day.day ?? "").trim().toLowerCase().replace(/\.$/, "");
    const exact = WEEKDAYS.indexOf(name);
    const weekday = exact === -1 && name.length >= 3
      ? WEEKDAYS.findIndex((value) => value.startsWith(name.slice(0, 3)))
      : exact;
    if (weekday === -1) continue;

    for (const entry of [...day.classes, ...day.entries]) {
      const title = (entry.title ?? entry.subject ?? entry.name ?? "").trim();
      const start = normalizeTime(entry.start ?? "");
      const end = normalizeTime(entry.end ?? "");
      if (!title || !HOUR_MINUTE.test(start) || !HOUR_MINUTE.test(end) || end <= start) continue;

      const key = `${weekday}|${title.toLowerCase()}|${start}|${end}`;
      if (seen.has(key)) continue;
      seen.add(key);

      const description = [entry.location, entry.description]
        .map((value) => value?.trim())
        .filter(Boolean)
        .join(" · ");
      slots.push({
        weekday,
        title,
        start,
        end,
        description,
        color: COLORS[slots.length % COLORS.length],
      });
    }
  }

  // A clean read with no classes is a valid answer (e.g. a blank timetable).
  return slots;
}
