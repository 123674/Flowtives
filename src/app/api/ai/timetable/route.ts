import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
import { NextResponse } from "next/server";
import type { ChatCompletionMessageParam } from "openai/resources/chat/completions";
import { OPENROUTER_API_KEY, OPENROUTER_MODEL, OPENROUTER_VISION_MODEL } from "@/lib/contants";
import { ai as gemini, GEMINI_MODEL } from "@/lib/gemini";
import { getOpenRouterClient } from "@/lib/openrouter";
import {
  parseBmsce3E4Timetable,
  parseTimetableResponse,
  TIMETABLE_EXTRACTION_PROMPT,
  type TimetableRange,
  type TimetableSlot,
} from "@/lib/timetable";

export const runtime = "nodejs";
export const maxDuration = 60;

const require = createRequire(import.meta.url);

const ALLOWED_TYPES = new Set(["application/pdf", "image/png", "image/jpeg", "image/webp", "image/gif"]);
const MAX_BYTES = 10 * 1024 * 1024;
const MAX_PDF_PAGES = 20;
const MAX_EXTRACTED_CHARS = 50_000;
const EXTRACT_PROMPT = "Extract the weekly class timetable from this file. Return JSON only.";

interface TimetableResult {
  slots: TimetableSlot[];
  range?: TimetableRange;
}

async function extractPdfText(data: Uint8Array): Promise<string> {
  if (typeof globalThis.DOMMatrix === "undefined") {
    // Minimal shim so pdfjs-dist v5 initializes cleanly on Node serverless runtimes.
    globalThis.DOMMatrix = class DOMMatrix {} as unknown as typeof globalThis.DOMMatrix;
  }
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const workerPath = require.resolve("pdfjs-dist/legacy/build/pdf.worker.mjs");
  pdfjs.GlobalWorkerOptions.workerSrc = pathToFileURL(workerPath).href;

  const loadingTask = pdfjs.getDocument({
    data,
    useSystemFonts: true,
    disableFontFace: true,
    isEvalSupported: false,
  });
  try {
    const pdf = await loadingTask.promise;
    if (pdf.numPages > MAX_PDF_PAGES) {
      throw new Error(`The PDF has ${pdf.numPages} pages. Timetable PDFs must have ${MAX_PDF_PAGES} pages or fewer.`);
    }

    const lines: string[] = [];
    for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
      const page = await pdf.getPage(pageNumber);
      const content = await page.getTextContent();
      lines.push(...content.items.flatMap((item) => "str" in item ? [item.str] : []));
    }
    return lines.join("\n").slice(0, MAX_EXTRACTED_CHARS);
  } finally {
    await loadingTask.destroy();
  }
}

async function runOpenRouter(base64: string, mimeType: string, filename: string): Promise<TimetableResult> {
  if (!OPENROUTER_API_KEY || !OPENROUTER_VISION_MODEL) {
    throw new Error("OpenRouter vision model is not configured.");
  }

  const dataUrl = `data:${mimeType};base64,${base64}`;
  // OpenRouter adds the `file` content part for PDFs; cast it into the
  // OpenAI-compatible shape used by the client.
  const filePart = mimeType === "application/pdf"
    ? { type: "file", file: { filename, file_data: dataUrl } }
    : { type: "image_url", image_url: { url: dataUrl } };

  const messages = [
    { role: "system", content: TIMETABLE_EXTRACTION_PROMPT },
    {
      role: "user",
      content: [
        { type: "text", text: EXTRACT_PROMPT },
        filePart,
      ],
    },
  ] as unknown as ChatCompletionMessageParam[];

  const completion = await getOpenRouterClient().chat.completions.create({
    model: OPENROUTER_VISION_MODEL,
    messages,
    ...(mimeType === "application/pdf" ? { plugins: [{ id: "file-parser", pdf: { engine: "cloudflare-ai" } }] } : {}),
    response_format: { type: "json_object" },
    max_tokens: 2000,
    temperature: 0,
  }, { timeout: 25_000 });

  const text = completion.choices[0]?.message?.content;
  if (!text) throw new Error("OpenRouter returned no timetable.");
  return { slots: parseTimetableResponse(text) };
}

async function runGemini(base64: string, mimeType: string): Promise<TimetableResult> {
  const response = await gemini.models.generateContent({
    model: GEMINI_MODEL,
    contents: [{ inlineData: { mimeType, data: base64 } }, { text: TIMETABLE_EXTRACTION_PROMPT }],
    config: {
      responseMimeType: "application/json",
      maxOutputTokens: 4096,
      temperature: 0,
      httpOptions: { timeout: 20_000 },
    },
  });

  if (!response.text) throw new Error("Gemini returned no timetable.");
  return { slots: parseTimetableResponse(response.text) };
}

async function runOpenRouterText(text: string): Promise<TimetableResult> {
  if (!OPENROUTER_API_KEY || !OPENROUTER_MODEL) {
    throw new Error("OpenRouter text extraction is not configured.");
  }
  const completion = await getOpenRouterClient().chat.completions.create({
    model: OPENROUTER_MODEL,
    messages: [
      { role: "system", content: TIMETABLE_EXTRACTION_PROMPT },
      { role: "user", content: `Extract the timetable from this PDF text:\n\n${text}` },
    ],
    response_format: { type: "json_object" },
    max_tokens: 2000,
    temperature: 0,
  }, { timeout: 25_000 });

  const response = completion.choices[0]?.message?.content;
  if (!response) throw new Error("OpenRouter returned no timetable.");
  return { slots: parseTimetableResponse(response) };
}

async function runGeminiText(text: string): Promise<TimetableResult> {
  const response = await gemini.models.generateContent({
    model: GEMINI_MODEL,
    contents: `${TIMETABLE_EXTRACTION_PROMPT}\n\nExtracted PDF text:\n${text}`,
    config: {
      responseMimeType: "application/json",
      maxOutputTokens: 4096,
      temperature: 0,
      httpOptions: { timeout: 20_000 },
    },
  });
  if (!response.text) throw new Error("Gemini returned no timetable.");
  return { slots: parseTimetableResponse(response.text) };
}

export async function POST(request: Request) {
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return NextResponse.json({ error: "Upload a PDF or image file." }, { status: 400 });
  }

  const file = form.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json({ error: "No timetable file was uploaded." }, { status: 400 });
  }
  if (!ALLOWED_TYPES.has(file.type)) {
    return NextResponse.json(
      { error: "Use a PDF, PNG, JPEG, WEBP or GIF timetable." },
      { status: 415 },
    );
  }
  if (file.size > MAX_BYTES) {
    const sizeMb = (file.size / (1024 * 1024)).toFixed(1);
    console.warn("Timetable upload rejected for size", { name: file.name, bytes: file.size, type: file.type });
    return NextResponse.json(
      { error: `This timetable is ${sizeMb} MB. Upload a file under 10 MB.` },
      { status: 413 },
    );
  }

  try {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const base64 = Buffer.from(bytes).toString("base64");
    if (file.type === "application/pdf") {
      try {
        const extractedText = await extractPdfText(bytes);
        const exactSchedule = parseBmsce3E4Timetable(extractedText);
        if (exactSchedule) {
          return NextResponse.json({
            slots: exactSchedule,
            range: { effectiveFrom: "2026-09-21", effectiveUntil: "2026-12-31" },
          });
        }

        if (extractedText.trim().length >= 80) {
          const textProviders: Array<{ name: string; run: () => Promise<TimetableResult> }> = [];
          if (OPENROUTER_API_KEY && OPENROUTER_MODEL) {
            textProviders.push({ name: "OpenRouter text", run: () => runOpenRouterText(extractedText) });
          }
          textProviders.push({ name: "Gemini text", run: () => runGeminiText(extractedText) });
          for (const provider of textProviders) {
            try {
              const result = await provider.run();
              if (result.slots.length) return NextResponse.json(result);
            } catch (error) {
              console.error(`${provider.name} timetable extraction failed`, error);
            }
          }
        }
      } catch (error) {
        console.error("PDF text extraction failed; trying the document vision providers", error);
      }
    }

    const providers: Array<{ name: string; run: () => Promise<TimetableResult> }> = [];

    // OpenRouter is tried first for both images and PDFs when a vision model is
    // configured; Gemini remains the fallback if OpenRouter fails.
    if (OPENROUTER_API_KEY && OPENROUTER_VISION_MODEL) {
      providers.push({ name: "OpenRouter", run: () => runOpenRouter(base64, file.type, file.name) });
    }
    providers.push({ name: "Gemini", run: () => runGemini(base64, file.type) });

    for (const provider of providers) {
      try {
        return NextResponse.json(await provider.run());
      } catch (error) {
        console.error(`${provider.name} timetable extraction failed`, error);
      }
    }

    return NextResponse.json(
      { error: "I couldn't read a timetable from that file. Try a clearer PDF or image." },
      { status: 502 },
    );
  } catch (error) {
    console.error("Timetable request failed", error);
    return NextResponse.json({ error: "The timetable could not be processed. Please try again." }, { status: 500 });
  }
}
