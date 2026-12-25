import "server-only";
import { createHash } from "node:crypto";
import { accessState } from "./store";
import {
  actualOrigin,
  createDesignSession,
  designCookie,
  ssoConfig,
  verifyAssertion,
} from "./mishop-sso-protocol";

const ledger = "mishop_sso_replay";
const MAX_BODY = 8192;
const commonHeaders = {
  "Cache-Control": "no-store",
  "Referrer-Policy": "no-referrer",
  "X-Content-Type-Options": "nosniff",
};
function failure(status: number) {
  return new Response("MiShop 设计工作台登录失败，请返回 MiShop 重试。", {
    status,
    headers: { ...commonHeaders, "Content-Type": "text/plain; charset=utf-8" },
  });
}
async function readAssertion(request: Request) {
  if (
    (request.headers.get("content-type") || "").split(";")[0].trim().toLowerCase() !==
      "application/x-www-form-urlencoded" ||
    Number(request.headers.get("content-length") || 0) > MAX_BODY ||
    !request.body
  )
    return;
  const reader = request.body.getReader();
  let bytes = 0;
  const chunks: Uint8Array[] = [];
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > MAX_BODY) {
        await reader.cancel().catch(() => {});
        return;
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const form = new URLSearchParams(Buffer.concat(chunks).toString("utf8"));
  if ([...form.keys()].length !== 1 || !form.has("assertion")) return;
  return form.get("assertion") || undefined;
}
/** One-time assertion replay protection across process restarts and concurrent requests. */
async function consume(jti: string, expires: number, issuer: string, now: number) {
  const key = createHash("sha256")
    .update(issuer + "\0" + jti)
    .digest("hex");
  return accessState(
    true,
    (state) => {
      const rows = (state.records[ledger] || []).filter((row) => Number(row.expires) > now);
      state.records[ledger] = rows;
      if (rows.some((row) => row.key === key) || rows.length >= 4096) return false;
      rows.push({ id: state.nextId++, key, expires });
      return true;
    },
    [ledger],
  );
}
export async function exchangeMiShopAssertion(request: Request) {
  const config = ssoConfig();
  if (!config) return failure(404);
  if (
    request.method !== "POST" ||
    request.headers.get("origin") !== config.issuer ||
    actualOrigin(request) !== config.audience ||
    new URL(request.url).search
  )
    return failure(403);
  try {
    const token = await readAssertion(request);
    const now = Math.floor(Date.now() / 1000);
    const claims = token && verifyAssertion(token, config, now);
    if (!claims) return failure(401);
    if (
      !(await consume(claims.jti, claims.exp, claims.iss, now)) ||
      claims.exp <= Math.floor(Date.now() / 1000)
    )
      return failure(401);
    return new Response(null, {
      status: 303,
      headers: {
        ...commonHeaders,
        Location: claims.returnTo,
        "Set-Cookie": designCookie(createDesignSession(config, claims, now), config),
      },
    });
  } catch {
    return failure(503);
  }
}
