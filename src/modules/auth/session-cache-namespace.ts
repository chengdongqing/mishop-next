import { createHash } from "node:crypto";
import { databaseUrl } from "@/infrastructure/config";
/** The logical DB/deployment identity excludes credentials. All app instances using the same
 * logical DB but different endpoint aliases must set the same explicit deployment namespace. */
export function authCacheNamespace(
  raw = databaseUrl(),
  explicit = process.env.AUTH_CACHE_NAMESPACE,
) {
  const url = new URL(raw),
    host = url.hostname.toLowerCase(),
    schema = decodeURIComponent(url.pathname.slice(1));
  const endpoint = ["localhost", "127.0.0.1", "[::1]", "::1"].includes(host) ? "loopback" : host;
  const override = explicit?.trim();
  if (override && override.length > 128) throw Error("Invalid authentication cache namespace");
  const identity = JSON.stringify(
    override
      ? ["deployment", override, schema]
      : ["database", endpoint, url.port || "3306", schema],
  );
  return createHash("sha256").update(identity).digest("hex");
}
