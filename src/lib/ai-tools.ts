import "server-only";
import { Type, type FunctionDeclaration } from "@google/genai";
import type { ChatCompletionTool } from "openai/resources/chat/completions";
import { z } from "zod";
import type { CalEvent, CalendarChange } from "@/app/calendar/lib";

const eventFields = ["id", "title", "description", "date", "start", "end"] as const;
const eventColors = ["lavender", "mint", "blue", "peach"] as const;
const eventProperties = {
  title: { type: Type.STRING, description: "Short event title." },
  date: { type: Type.STRING, description: "Event date in YYYY-MM-DD format." },
  start: { type: Type.STRING, description: "Start time in 24-hour HH:MM format." },
  end: { type: Type.STRING, description: "End time in 24-hour HH:MM format." },
  description: { type: Type.STRING, description: "Optional event description." },
  color: { type: Type.STRING, enum: [...eventColors], description: "Calendar color." },
};
const openAiEventProperties = {
  title: { type: "string", description: "Short event title." },
  date: { type: "string", description: "Event date in YYYY-MM-DD format." },
  start: { type: "string", description: "Start time in 24-hour HH:MM format." },
  end: { type: "string", description: "End time in 24-hour HH:MM format." },
  description: { type: "string", description: "Optional event description." },
  color: { type: "string", enum: [...eventColors], description: "Calendar color." },
};

export const functionDeclarations: FunctionDeclaration[] = [
  {
    name: "get_my_events",
    description:
      "Find events in the current user's calendar. Use this before answering questions about their schedule.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        limit: {
          type: Type.INTEGER,
          description: "Maximum number of matching events to return, from 1 to 50.",
        },
        startDate: {
          type: Type.STRING,
          description: "Optional inclusive start date in YYYY-MM-DD format.",
        },
        endDate: {
          type: Type.STRING,
          description: "Optional inclusive end date in YYYY-MM-DD format.",
        },
        query: {
          type: Type.STRING,
          description: "Optional case-insensitive keyword in the event title or description.",
        },
        fields: {
          type: Type.ARRAY,
          items: { type: Type.STRING, enum: [...eventFields] },
          description: "Event fields to return. Defaults to all fields.",
        },
      },
    },
  },
  {
    name: "manage_events",
    description:
      "Prepare one batch of calendar changes for user confirmation. Use create to add, update with an eventId and changed fields to edit, or delete with an eventId to remove. First call get_my_events when identifying events. Never claim changes were saved; the user must confirm the batch.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        changes: {
          type: Type.ARRAY,
          description: "The complete batch of event changes requested by the user.",
          items: {
            type: Type.OBJECT,
            properties: {
              action: { type: Type.STRING, enum: ["create", "update", "delete"] },
              eventId: { type: Type.STRING, description: "Required for update and delete." },
              event: {
                type: Type.OBJECT,
                properties: eventProperties,
                required: ["title", "date", "start", "end"],
              },
              updates: { type: Type.OBJECT, properties: eventProperties },
            },
            required: ["action"],
          },
        },
      },
      required: ["changes"],
    },
  },
];

// OpenRouter speaks the OpenAI-compatible chat completions tool format.
// Both tool lists feed the same runTool implementation below.
export const openAiTools: ChatCompletionTool[] = [
  {
    type: "function",
    function: {
      name: "get_my_events",
      description:
        "Find events in the current user's calendar. Use this before answering questions about their schedule.",
      parameters: {
        type: "object",
        properties: {
          limit: {
            type: "integer",
            description: "Maximum number of matching events to return, from 1 to 50.",
          },
          startDate: {
            type: "string",
            description: "Optional inclusive start date in YYYY-MM-DD format.",
          },
          endDate: {
            type: "string",
            description: "Optional inclusive end date in YYYY-MM-DD format.",
          },
          query: {
            type: "string",
            description: "Optional case-insensitive keyword in the event title or description.",
          },
          fields: {
            type: "array",
            items: { type: "string", enum: [...eventFields] },
            description: "Event fields to return. Defaults to all fields.",
          },
        },
      },
    },
  },
  {
    type: "function",
    function: {
      name: "manage_events",
      description:
        "Prepare one batch of calendar changes for user confirmation. Use create to add, update with an eventId and changed fields to edit, or delete with an eventId to remove. First call get_my_events when identifying events. Never claim changes were saved; the user must confirm the batch.",
      parameters: {
        type: "object",
        properties: {
          changes: {
            type: "array",
            description: "The complete batch of event changes requested by the user.",
            items: {
              type: "object",
              properties: {
                action: { type: "string", enum: ["create", "update", "delete"] },
                eventId: { type: "string", description: "Required for update and delete." },
                event: {
                  type: "object",
                  properties: openAiEventProperties,
                  required: ["title", "date", "start", "end"],
                },
                updates: { type: "object", properties: openAiEventProperties },
              },
              required: ["action"],
            },
          },
        },
        required: ["changes"],
      },
    },
  },
];

const dateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine((value) => {
    const date = new Date(`${value}T00:00:00Z`);
    return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
  }, "Expected a valid calendar date.");
const timeSchema = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);

const getMyEventsArgs = z.object({
  limit: z.number().int().min(1).max(50).default(10),
  startDate: dateSchema.optional(),
  endDate: dateSchema.optional(),
  query: z.string().trim().max(200).optional(),
  fields: z.array(z.enum(eventFields)).min(1).default([...eventFields]),
});

const eventDraftSchema = z
  .object({
    title: z.string().trim().min(1).max(120),
    date: dateSchema,
    start: timeSchema,
    end: timeSchema,
    description: z.string().trim().max(1000).default(""),
    color: z.enum(eventColors).default("lavender"),
  })
  .refine((event) => event.end > event.start, {
    message: "The event end time must be after its start time.",
    path: ["end"],
  });
const eventUpdatesSchema = z
  .object({
    title: z.string().trim().min(1).max(120).optional(),
    date: dateSchema.optional(),
    start: timeSchema.optional(),
    end: timeSchema.optional(),
    description: z.string().trim().max(1000).optional(),
    color: z.enum(eventColors).optional(),
  })
  .refine((updates) => Object.keys(updates).length > 0, "Provide at least one field to update.");
const manageEventsArgs = z.object({
  changes: z
    .array(
      z.discriminatedUnion("action", [
        z.object({ action: z.literal("create"), event: eventDraftSchema }),
        z.object({
          action: z.literal("update"),
          eventId: z.string().min(1).max(100),
          updates: eventUpdatesSchema,
        }),
        z.object({ action: z.literal("delete"), eventId: z.string().min(1).max(100) }),
      ]),
    )
    .min(1)
    .max(50),
});

export async function runTool(name: string, args: unknown, events: CalEvent[]) {
  switch (name) {
    case "get_my_events": {
      const parsed = getMyEventsArgs.parse(args ?? {});
      if (parsed.startDate && parsed.endDate && parsed.startDate > parsed.endDate) {
        throw new Error("startDate must be on or before endDate.");
      }

      const query = parsed.query?.toLocaleLowerCase();
      const matchingEvents = events.filter((event) => {
        if (parsed.startDate && event.date < parsed.startDate) return false;
        if (parsed.endDate && event.date > parsed.endDate) return false;
        if (query && !`${event.title} ${event.description}`.toLocaleLowerCase().includes(query)) {
          return false;
        }
        return true;
      });

      return {
        type: "events" as const,
        events: matchingEvents.slice(0, parsed.limit).map((event) =>
          Object.fromEntries(parsed.fields.map((field) => [field, event[field]])),
        ),
        total: matchingEvents.length,
      };
    }
    case "manage_events": {
      const parsed = manageEventsArgs.parse(args ?? {});
      const eventsById = new Map(events.map((event) => [event.id, event]));
      const usedIds = new Set<string>();
      const changes: CalendarChange[] = [];

      for (const change of parsed.changes) {
        if (change.action === "create") {
          changes.push({ action: "create", event: change.event });
          continue;
        }

        if (usedIds.has(change.eventId)) {
          throw new Error(`Event ${change.eventId} appears more than once in this change batch.`);
        }
        usedIds.add(change.eventId);
        const before = eventsById.get(change.eventId);
        if (!before) throw new Error(`Event ${change.eventId} was not found in the current calendar.`);

        if (change.action === "delete") {
          changes.push({ action: "delete", before });
          continue;
        }

        const event: CalEvent = { ...before, ...change.updates };
        if (event.end <= event.start) {
          throw new Error(`The updated end time must be after the start time for "${before.title}".`);
        }
        changes.push({ action: "update", before, event });
      }

      return { type: "event_changes" as const, changes };
    }
    default:
      throw new Error(`Unknown AI tool: ${name}`);
  }
}
