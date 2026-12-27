import { email } from "./schemas";

/** GitHub public profile.email is not evidence of verification. Use only the
 * authenticated /user/emails response and explicit primary + verified flags. */
export function verifiedPrimaryGithubEmail(payload: unknown) {
  if (!Array.isArray(payload)) return null;
  const primary = payload.filter(
    (entry) => entry && typeof entry === "object" && entry.primary === true,
  );
  if (primary.length !== 1 || primary[0].verified !== true) return null;
  const parsed = email.safeParse(primary[0].email);
  if (!parsed.success || /@(?:users\.)?noreply\.github\.com$/i.test(parsed.data)) return null;
  return parsed.data;
}
export type GithubEmailReason =
  | "missing_access_token"
  | "missing_email_scope"
  | "provider_http_error"
  | "no_verified_primary_email"
  | "provider_request_failed"
  | "bound"
  | "already_present"
  | "email_already_used"
  | "binding_unchanged"
  | "binding_failed";
type EmailOutcome =
  | { email: string; reason: "verified" }
  | { email: null; reason: GithubEmailReason; status?: number };
export async function fetchGithubEmailOutcome(
  accessToken: unknown,
  scope?: unknown,
): Promise<EmailOutcome> {
  if (typeof accessToken !== "string" || !accessToken || /\s/.test(accessToken)) {
    return { email: null, reason: "missing_access_token" };
  }
  const hasScope =
    typeof scope === "string"
      ? scope.split(/[\s,]+/).some((s) => s === "user" || s === "user:email")
      : undefined;
  try {
    const response = await fetch("https://api.github.com/user/emails", {
      method: "GET",
      headers: {
        Accept: "application/vnd.github+json",
        Authorization: `Bearer ${accessToken}`,
        "X-GitHub-Api-Version": "2022-11-28",
        "User-Agent": "MiShop",
      },
      redirect: "error",
      cache: "no-store",
      signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) {
      return {
        email: null,
        reason: hasScope === false ? "missing_email_scope" : "provider_http_error",
        status: response.status,
      };
    }
    const verified = verifiedPrimaryGithubEmail(await response.json());
    return verified
      ? { email: verified, reason: "verified" }
      : { email: null, reason: "no_verified_primary_email" };
  } catch {
    // Missing scope or provider outage must not prevent a valid GitHub login.
    // Never log the provider response, OAuth token or email list.
    return { email: null, reason: "provider_request_failed" };
  }
}

export async function fetchVerifiedGithubEmail(accessToken: unknown, scope?: unknown) {
  return (await fetchGithubEmailOutcome(accessToken, scope)).email;
}
