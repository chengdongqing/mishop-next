import { email } from "./schemas";

/** Google sub is a case-sensitive opaque identifier, not an email address. */
export function googleId(value: unknown): string | null {
  return typeof value === "string" && /^[A-Za-z0-9_-]{1,128}$/.test(value) ? value : null;
}

/** Called only for profile claims already validated by Auth.js OIDC.
 * Google is authoritative for Gmail and its hosted Workspace accounts;
 * other domains still require our own mailbox challenge (even if verified
 * by Google in the past). Never use email as an identity key. */
export function verifiedGoogleEmail(profile: unknown): string | null {
  if (!profile || typeof profile !== "object") return null;
  const claims = profile as Record<string, unknown>;
  if (claims.email_verified !== true) return null;
  const parsed = email.safeParse(claims.email);
  if (!parsed.success) return null;
  const domain = parsed.data.slice(parsed.data.lastIndexOf("@") + 1);
  const hosted = typeof claims.hd === "string" && claims.hd.trim().toLowerCase() === domain;
  return domain === "gmail.com" || hosted ? parsed.data : null;
}
