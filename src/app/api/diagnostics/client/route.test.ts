import { expect, it, vi } from "vite-plus/test";
import { diagnosticContext, type DiagnosticRequest } from "@/modules/diagnostics/request-context";
const { capture, principal } = vi.hoisted(() => ({
  capture: vi.fn(),
  principal: vi.fn(async () => ({ userId: 57 })),
}));
vi.mock("@/modules/diagnostics/recorder", () => ({ captureBrowserError: capture }));
vi.mock("@/services/mobile-api/http", () => ({
  resolvePrincipal: principal,
  requestOriginAllowed: () => true,
}));
import { POST } from "./route";
const detail = {
  error: "TypeError",
  message: "undefined-property",
  frames: ["src/modules/auth/session.ts:1:2"],
  truncated: false,
};
function req(body: unknown, origin = true) {
  return new Request("https://fixture.invalid/api/diagnostics/client", {
    method: "POST",
    body: JSON.stringify(body),
    headers: {
      "content-type": "application/json",
      ...(origin ? { origin: "https://fixture.invalid", "sec-fetch-site": "same-origin" } : {}),
    },
  });
}
it("rejects non-same-origin, oversized and unredacted reports without auth", async () => {
  expect((await POST(req({ detail }, false))).status).toBe(403);
  expect((await POST(req({ detail: "x".repeat(17_000) }))).status).toBe(413);
  expect(
    (await POST(req({ route: "/products/secret", source: "browser-error", detail }))).status,
  ).toBe(400);
  expect(principal).not.toHaveBeenCalled();
  expect(capture).not.toHaveBeenCalled();
});
it("attributes only to server-verified principal and ignores spoofed fields", async () => {
  const context: DiagnosticRequest = {
    route: "/api/diagnostics/client",
    requestId: "12345678-abcd-4321-abcd-123456789012",
    method: "POST",
    ip: "127.0.0.1",
    timezone: "UTC",
  };
  const response = await diagnosticContext.run(context, () =>
    POST(
      req({
        route: "/products/…",
        source: "browser-error",
        detail,
        timezone: "Asia/Shanghai",
        userId: 999,
        ip: "9.9.9.9",
        level: "info",
      }),
    ),
  );
  expect(response.status).toBe(204);
  expect(context).toMatchObject({ userId: 57, ip: "127.0.0.1", auth: "authenticated" });
  expect(capture).toHaveBeenCalledWith(detail, "browser-error", "/products/…", "Asia/Shanghai");
});
