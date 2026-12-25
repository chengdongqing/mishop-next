import { timingSafeEqual } from "node:crypto";
import { initializeLocalDatabase, InitializationError } from "./initialize";

export const runtime = "nodejs";

export function GET() {
  return process.env.NODE_ENV === "development"
    ? new Response("Run vp run db:init in the project directory; GET never modifies data.")
    : new Response(null, { status: 404 });
}

export async function POST(request: Request) {
  const token = process.env.MISHOP_SEED_TOKEN;
  const received = request.headers.get("authorization");
  if (process.env.NODE_ENV !== "development" || !token || token.length < 32) {
    return new Response(null, { status: 404 });
  }
  const expected = Buffer.from(`Bearer ${token}`);
  const actual = Buffer.from(received ?? "");
  if (actual.length !== expected.length || !timingSafeEqual(expected, actual)) {
    return new Response(null, { status: 403 });
  }
  try {
    return Response.json(await initializeLocalDatabase());
  } catch (error) {
    if (error instanceof InitializationError)
      return Response.json({ message: error.message }, { status: 409 });
    return Response.json({ message: "Database initialization failed." }, { status: 500 });
  }
}
