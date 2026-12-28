import { NextResponse } from "next/server";
import { cookies } from "next/headers";

export async function POST(request: Request) {
  const mode = (await cookies()).get("release-server-mode")?.value === "local" ? "local" : "remote";
  const endpoint = mode === "local"
    ? process.env.RELEASE_GRAPHQL_LOCAL_URL || "http://localhost:4000/graphql"
    : process.env.RELEASE_GRAPHQL_URL;
  const secret = mode === "remote" ? process.env.RELEASE_GRAPHQL_SECRET : undefined;
  if (!endpoint || (mode === "remote" && !secret)) {
    return NextResponse.json({ errors: [{ message: "The selected GraphQL service is not configured." }] }, { status: 500 });
  }

  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return NextResponse.json({ errors: [{ message: "Request body must be valid JSON." }] }, { status: 400 });
  }

  try {
    const upstream = await fetch(endpoint, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-hasura-role": "user-dev",
        ...(secret ? { "x-hasura-admin-secret": secret } : {}),
      },
      body: JSON.stringify(payload),
      cache: "no-store",
    });
    const body = await upstream.text();
    return new Response(body, {
      status: upstream.status,
      headers: { "content-type": upstream.headers.get("content-type") ?? "application/json" },
    });
  } catch {
    return NextResponse.json({ errors: [{ message: "Could not reach the GraphQL service." }] }, { status: 502 });
  }
}
