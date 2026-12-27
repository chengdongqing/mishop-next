import { getDatabase } from "@/infrastructure/database";
import { EventError, applyProductionCallback, claimPodEvent } from "./repository";
import {
  actualEventHost,
  callbackPath,
  callbackSchema,
  claimPath,
  claimSchema,
  eventConfig,
  signedHeaders,
  verifySignature,
  type EventPath,
} from "./protocol";
const maxBytes = 64 * 1024;
async function readBody(request: Request) {
  if (
    (request.headers.get("content-type") ?? "").split(";")[0].trim().toLowerCase() !==
    "application/json"
  )
    throw new EventError(415, "JSON required");
  if (Number(request.headers.get("content-length") ?? 0) > maxBytes || !request.body)
    throw new EventError(413, "body too large");
  let size = 0;
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxBytes) {
        await reader.cancel().catch(() => {});
        throw new EventError(413, "body too large");
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(Buffer.concat(chunks));
  } catch {
    throw new EventError(400, "invalid UTF-8");
  }
}
function fail(status: number) {
  return Response.json(
    {
      v: 1,
      error:
        status === 409
          ? "conflict"
          : status === 401
            ? "unauthorized"
            : status === 404
              ? "not-found"
              : "request-failed",
    },
    { status, headers: { "cache-control": "no-store", "x-content-type-options": "nosniff" } },
  );
}
export async function handlePodEventRequest(request: Request, path: EventPath) {
  const config = eventConfig();
  if (!config) return fail(404);
  if (!actualEventHost(request, config, path)) return fail(403);
  try {
    const raw = await readBody(request),
      now = Math.floor(Date.now() / 1000);
    const proof = verifySignature(config, "pod->mishop", path, request.headers, raw, now);
    if (!proof) return fail(401);
    let input: unknown;
    try {
      input = JSON.parse(raw);
    } catch {
      return fail(400);
    }
    let response: unknown;
    if (path === claimPath) {
      if (!claimSchema.safeParse(input).success) return fail(400);
      response = { v: 1, event: await claimPodEvent(getDatabase(), proof.nonce, now) };
    } else {
      const parsed = callbackSchema.safeParse(input);
      if (!parsed.success) return fail(400);
      const result = await applyProductionCallback(getDatabase(), proof.nonce, now, parsed.data);
      response = { v: 1, accepted: true, duplicate: result.duplicate };
    }
    const body = JSON.stringify(response);
    return new Response(body, {
      status: 200,
      headers: {
        ...signedHeaders(config, "mishop->pod", path, body),
        "x-content-type-options": "nosniff",
      },
    });
  } catch (e) {
    return fail(e instanceof EventError ? e.status : 503);
  }
}
export const claimRequest = (request: Request) => handlePodEventRequest(request, claimPath);
export const callbackRequest = (request: Request) => handlePodEventRequest(request, callbackPath);
