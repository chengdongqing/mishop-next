import { auth } from "@/auth";
import { sessionId } from "@/modules/auth/device-sessions";
import { userId as parseUserId } from "@/modules/auth/schemas";
import { getDatabase } from "@/infrastructure/database";
import { adminReaders, authSessions, users } from "@/lib/schema";
import { eq, and, gt } from "drizzle-orm";
import {
  currentRealtimeEpoch,
  issueRealtimeTicket,
  validRealtimeOrigin,
  type RealtimeTopic,
} from "@/infrastructure/realtime";
export const runtime = "nodejs";

export async function POST(request: Request) {
  const origin = request.headers.get("origin");
  const fetchSite = request.headers.get("sec-fetch-site");
  const response = (body: object, status = 200) =>
    Response.json(body, { status, headers: { "Cache-Control": "no-store", Vary: "Origin" } });
  if (
    !origin ||
    !validRealtimeOrigin(origin, request.headers.get("host")) ||
    (fetchSite && fetchSite !== "same-origin")
  )
    return response({}, 403);
  // No request body, topics, user ID, room or permissions from an untrusted client.
  // A public storefront is available to everyone; private rooms require verified identity.
  const topics: RealtimeTopic[] = ["storefront"];
  let userId: number | undefined;
  let epoch: string | undefined;
  try {
    const session = await auth();
    const principal = parseUserId(session?.user?.id);
    const sid = sessionId(session?.sessionId);
    const version = session?.sessionVersion;
    if (principal && sid && typeof version === "number") {
      // Snapshot revocation generation before the authoritative tracked-session read.
      epoch = await currentRealtimeEpoch(principal);
      const db = getDatabase();
      const [identity] = await db
        .select({ id: users.id })
        .from(users)
        .innerJoin(authSessions, eq(authSessions.userId, users.id))
        .where(
          and(
            eq(users.id, principal),
            eq(users.enabled, true),
            eq(users.sessionVersion, version),
            eq(authSessions.id, sid),
            eq(authSessions.sessionVersion, version),
            gt(authSessions.expiresAt, new Date()),
          ),
        )
        .limit(1);
      if (identity) {
        userId = identity.id;
        topics.push("payment");
        const [permission] = await db
          .select({ allowed: adminReaders.canReadOverview })
          .from(adminReaders)
          .where(eq(adminReaders.userId, userId))
          .limit(1);
        if (permission?.allowed) topics.push("overview");
      }
    }
    return response({ ticket: await issueRealtimeTicket({ origin, topics, userId, epoch }) });
  } catch {
    return response({}, 503);
  }
}
