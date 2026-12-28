import { NextResponse } from "next/server";

export async function POST(request: Request) {
  const endpoint = process.env.RELEASE_GRAPHQL_URL;
  const secret = process.env.RELEASE_GRAPHQL_SECRET;
  if (!endpoint || !secret) {
    return NextResponse.json({ errors: [{ message: "GraphQL URL or server secret is not configured." }] }, { status: 500 });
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
        "x-hasura-admin-secret": secret,
        "x-hasura-role": "user-dev",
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
