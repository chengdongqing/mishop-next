import { captureBrowserError } from "@/modules/diagnostics/recorder";
import {
  diagnosticContext,
  recordDiagnosticPrincipal,
} from "@/modules/diagnostics/request-context";
import { safeRoute, safeTimezone } from "@/modules/diagnostics/contract";
import {
  validateErrorDetail,
  errorSources,
  type ErrorSource,
} from "@/modules/diagnostics/error-details";
import { resolvePrincipal, requestOriginAllowed } from "@/services/mobile-api/http";
const limit = 16_384;
type Rate = { at: number; count: number; peers: Map<string, number> };
const state = globalThis as typeof globalThis & { mishopBrowserDiagnosticsRate?: Rate };
function permit(peer: string) {
  const now = Date.now();
  let rate = state.mishopBrowserDiagnosticsRate;
  if (!rate || now - rate.at >= 60_000)
    rate = state.mishopBrowserDiagnosticsRate = { at: now, count: 0, peers: new Map() };
  const count = rate.peers.get(peer) ?? 0;
  if (rate.count >= 120 || count >= 12) return false;
  rate.count++;
  rate.peers.set(peer, count + 1);
  return true;
}
const reply = (status: number) =>
  new Response(null, { status, headers: { "Cache-Control": "no-store" } });
export async function POST(request: Request) {
  // Same-origin browser intake only. Never trust claims of client identity or IP.
  if (
    !request.headers.get("origin") ||
    request.headers.get("sec-fetch-site") !== "same-origin" ||
    !requestOriginAllowed(request, true)
  )
    return reply(403);
  if (!/^application\/json(?:;|$)/i.test(request.headers.get("content-type") ?? ""))
    return reply(415);
  const length = Number(request.headers.get("content-length"));
  if (length > limit || !request.body) return reply(413);
  const context = diagnosticContext.getStore();
  const peer = context?.route === "/api/diagnostics/client" ? (context.ip ?? "unknown") : "unknown";
  if (!permit(peer)) return reply(429);
  const reader = request.body.getReader(),
    decoder = new TextDecoder();
  let size = 0,
    text = "";
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > limit) {
        await reader.cancel();
        return reply(413);
      }
      text += decoder.decode(value, { stream: true });
    }
    text += decoder.decode();
    const input = JSON.parse(text);
    if (
      !input ||
      typeof input.route !== "string" ||
      safeRoute(input.route) !== input.route ||
      !errorSources.includes(input.source) ||
      !String(input.source).startsWith("browser-") ||
      !validateErrorDetail(input.detail)
    )
      return reply(400);
    try {
      const principal = await resolvePrincipal(request);
      recordDiagnosticPrincipal(principal?.userId);
    } catch {
      /* auth unavailable is unknown */
    }
    captureBrowserError(
      input.detail,
      input.source as ErrorSource,
      input.route,
      safeTimezone(input.timezone),
    );
    return reply(204);
  } catch {
    return reply(400);
  } finally {
    reader.releaseLock();
  }
}
