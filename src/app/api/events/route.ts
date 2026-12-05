import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { FirebaseAuthError, getFirebaseUserId } from "@/lib/firebase-user";

const eventSchema = z.object({
  id: z.string().min(1).max(100),
  title: z.string().trim().min(1).max(120),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  start: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
  end: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
  description: z.string().max(1000),
  color: z.enum(["lavender", "mint", "blue", "peach"]),
});

const eventsRequestSchema = z.object({
  events: z.array(eventSchema).max(2000),
});

function handleError(error: unknown, message: string) {
  if (error instanceof FirebaseAuthError) {
    return NextResponse.json({ error: error.message }, { status: error.status });
  }
  console.error(message, error);
  return NextResponse.json({ error: message }, { status: 500 });
}

export async function GET(request: Request) {
  try {
    const ownerId = await getFirebaseUserId(request);
    const records = await prisma.calendarEvent.findMany({
      where: { ownerId },
      orderBy: [{ date: "asc" }, { start: "asc" }],
    });

    return NextResponse.json({
      events: records.map(({ id, title, date, start, end, description, color }) => ({
        id,
        title,
        date,
        start,
        end,
        description,
        color,
      })),
    });
  } catch (error) {
    return handleError(error, "Events could not be loaded from the database.");
  }
}

export async function PUT(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Request body must be valid JSON." }, { status: 400 });
  }

  const parsed = eventsRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid events payload.", details: z.flattenError(parsed.error).fieldErrors },
      { status: 400 },
    );
  }

  const ids = new Set(parsed.data.events.map((event) => event.id));
  if (ids.size !== parsed.data.events.length) {
    return NextResponse.json({ error: "Event IDs must be unique." }, { status: 400 });
  }

  try {
    const ownerId = await getFirebaseUserId(request);
    await prisma.$transaction(async (transaction) => {
      await transaction.calendarEvent.deleteMany({ where: { ownerId } });
      if (parsed.data.events.length) {
        await transaction.calendarEvent.createMany({
          data: parsed.data.events.map((event) => ({ ...event, ownerId })),
        });
      }
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    return handleError(error, "Events could not be saved to the database.");
  }
}
