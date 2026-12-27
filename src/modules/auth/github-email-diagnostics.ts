import { getRedis } from "@/infrastructure/redis";
import type { GithubEmailReason } from "./github-email";
const allowed = new Set<GithubEmailReason>([
  "missing_access_token",
  "missing_email_scope",
  "provider_http_error",
  "no_verified_primary_email",
  "provider_request_failed",
  "bound",
  "already_present",
  "email_already_used",
  "binding_unchanged",
  "binding_failed",
]);
/** Development-only short-lived diagnostic, intentionally never exposed in
 * JWT, session, client return value or external telemetry. */
export async function recordGithubEmailStatus(
  userId: number,
  reason: GithubEmailReason,
  status?: number,
) {
  if (
    process.env.NODE_ENV !== "development" ||
    !Number.isSafeInteger(userId) ||
    userId <= 0 ||
    !allowed.has(reason)
  )
    return;
  const diagnostic = {
    reason,
    ...(typeof status === "number" && Number.isInteger(status) && status >= 100 && status <= 599
      ? { status }
      : {}),
  };
  console.info("[OAuth GitHub] Email import result", diagnostic);
  // Redis failure must not prevent otherwise valid login.
  try {
    await getRedis().set(
      `auth:github-email-status:${userId}`,
      JSON.stringify(diagnostic),
      "EX",
      600,
    );
  } catch {
    /* no sensitive error object or token in logs */
  }
}
