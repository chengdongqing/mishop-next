import { createHash } from "node:crypto";
/** Namespace derived only from database server/database identity, never a
 * username/password or raw credential-bearing URL. Separate deployments
 * sharing Redis cannot accidentally search one another's catalog IDs. */
const url = URL.parse(process.env.DATABASE_URL ?? "");
const identity = createHash("sha256")
  .update(url ? url.host + url.pathname : "unconfigured")
  .digest("hex")
  .slice(0, 16);
export const SEARCH_PREFIX = "mishop:catalog-search:v2:" + identity + ":";
export const SEARCH_KEYS = {
  active: SEARCH_PREFIX + "active",
  revision: SEARCH_PREFIX + "revision",
  lock: SEARCH_PREFIX + "build-lock",
  gc: SEARCH_PREFIX + "retire",
  mutating: SEARCH_PREFIX + "mutating",
};

export type SearchNamespace = typeof SEARCH_KEYS & { prefix: string };
export const PUBLIC_SEARCH: SearchNamespace = { ...SEARCH_KEYS, prefix: SEARCH_PREFIX };
const adminPrefix = SEARCH_PREFIX + "admin:";
export const ADMIN_SEARCH: SearchNamespace = {
  prefix: adminPrefix,
  active: adminPrefix + "active",
  revision: SEARCH_KEYS.revision,
  lock: adminPrefix + "build-lock",
  gc: adminPrefix + "retire",
  mutating: adminPrefix + "mutating",
};
