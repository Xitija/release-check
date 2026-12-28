import { timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";

const COOKIE_NAME = "release-server-mode";
const COOKIE_AGE_SECONDS = 60 * 60 * 24 * 365;
type ServerMode = "local" | "remote";

function matchesSecret(candidate: unknown, expected: string) {
  if (typeof candidate !== "string") return false;
  const candidateBytes = Buffer.from(candidate);
  const expectedBytes = Buffer.from(expected);
  return candidateBytes.length === expectedBytes.length && timingSafeEqual(candidateBytes, expectedBytes);
}

export async function POST(request: Request) {
  const expectedSecret = process.env.ADMIN_SECRET;
  if (!expectedSecret) {
    return NextResponse.json({ error: "Admin access is not configured on this server." }, { status: 503 });
  }

  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return NextResponse.json({ error: "Request body must be valid JSON." }, { status: 400 });
  }
  if (!payload || typeof payload !== "object" || !matchesSecret((payload as { password?: unknown }).password, expectedSecret)) {
    return NextResponse.json({ error: "Incorrect password." }, { status: 401 });
  }

  const body = payload as { mode?: unknown };
  const cookieStore = await cookies();
  if (body.mode === undefined) {
    const selected = cookieStore.get(COOKIE_NAME)?.value;
    return NextResponse.json({ mode: selected === "local" ? "local" : "remote" });
  }
  if (body.mode !== "local" && body.mode !== "remote") {
    return NextResponse.json({ error: "Mode must be local or remote." }, { status: 400 });
  }

  cookieStore.set(COOKIE_NAME, body.mode as ServerMode, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: COOKIE_AGE_SECONDS,
  });
  return NextResponse.json({ mode: body.mode });
}
