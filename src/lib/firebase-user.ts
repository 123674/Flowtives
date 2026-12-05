import "server-only";
import { z } from "zod";

const firebaseLookupSchema = z.object({
  users: z.array(z.object({ localId: z.string().min(1) })).min(1),
});

export class FirebaseAuthError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = "FirebaseAuthError";
  }
}

export async function getFirebaseUserId(request: Request): Promise<string> {
  const authorization = request.headers.get("authorization");
  const token = authorization?.match(/^Bearer\s+(.+)$/i)?.[1];
  if (!token) {
    throw new FirebaseAuthError("Sign in to access your events.", 401);
  }

  const apiKey = process.env.NEXT_PUBLIC_FIREBASE_API_KEY;
  if (!apiKey) {
    throw new FirebaseAuthError("Firebase authentication is not configured.", 500);
  }

  const response = await fetch(
    `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(apiKey)}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ idToken: token }),
      cache: "no-store",
    },
  );

  if (!response.ok) {
    if (response.status >= 500) {
      throw new FirebaseAuthError("Firebase authentication is temporarily unavailable.", 502);
    }
    throw new FirebaseAuthError("Your sign-in session is invalid or expired.", 401);
  }

  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    throw new FirebaseAuthError("Firebase returned an invalid authentication response.", 502);
  }

  const parsed = firebaseLookupSchema.safeParse(payload);
  if (!parsed.success) {
    throw new FirebaseAuthError("Firebase returned an invalid authentication response.", 502);
  }

  return parsed.data.users[0].localId;
}
