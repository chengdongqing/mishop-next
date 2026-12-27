import { getToken } from "next-auth/jwt";
import { headers } from "next/headers";
import { userId } from "./schemas";
import { revokeSignedSession } from "./device-sessions";
/** Auth.js signOut catches event exceptions and clears the cookie regardless. For server-action
 * logout, first revoke the signed tokens server-side. On outage, keep the cookie and report failure.
 * Read cookies only (not untrusted client POST data or arbitrary Authorization headers). */
export async function revokeBrowserSessionBeforeLogout() {
  const h = await headers(),
    cookie = h.get("cookie");
  if (!cookie) return;
  const secret = process.env.AUTH_SECRET ?? process.env.NEXTAUTH_SECRET;
  if (!secret) throw Error("Session service unavailable");
  const secrets = [
    secret,
    ...[1, 2, 3].flatMap((i) =>
      process.env[`AUTH_SECRET_${i}`] ? [process.env[`AUTH_SECRET_${i}`]!] : [],
    ),
  ];
  const req = { headers: new Headers({ cookie }) };
  for (const secureCookie of [true, false]) {
    const token = await getToken({ req, secret: secrets, secureCookie });
    if (!token) continue;
    const id = userId(token.sub),
      version = token.sessionVersion;
    if (id && typeof version === "number" && Number.isSafeInteger(version) && version > 0) {
      if (!(await revokeSignedSession(id, version, token)))
        throw Error("Session revocation unavailable; retry sign out");
    }
  }
}
