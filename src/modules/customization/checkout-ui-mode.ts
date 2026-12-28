import "server-only";
import { headers } from "next/headers";
import { nativeCheckoutConfig } from "./checkout-mode";

/** UI flags are informational only. Mutation authorization still rechecks
 * same-origin/loopback and real publication/region readiness on the server. */
export async function nativeCheckoutUiMode() {
  const config = nativeCheckoutConfig();
  if (!config || config.mode === "isolated_fixture") return config?.mode ?? null;
  const host = (await headers()).get("host");
  if (!host) return null;
  if (config.mode === "manual") return host === new URL(config.origin).host ? config.mode : null;
  try {
    const url = new URL("http://" + host);
    return url.host === host && ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)
      ? config.mode
      : null;
  } catch {
    return null;
  }
}
