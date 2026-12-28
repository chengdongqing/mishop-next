import "server-only";

/** Explicit development smoke with its own isolated database and renderer. */
export type NativeCheckoutTestConfig = {
  profileFile: string;
  origin: string;
  renderSecret: string;
};
export function nativeCheckoutTestConfig(
  env: Record<string, string | undefined> = process.env,
): NativeCheckoutTestConfig | null {
  if (
    !["development", "test"].includes(env.NODE_ENV ?? "") ||
    env.VERCEL ||
    env.MISHOP_NATIVE_CHECKOUT_TEST !== "1"
  )
    return null;
  const profileFile = env.MISHOP_NATIVE_CHECKOUT_PROFILE_FILE;
  const origin = env.MISHOP_NATIVE_TEST_ORIGIN;
  const renderSecret = env.MISHOP_NATIVE_TEST_RENDER_SECRET;
  if (
    !profileFile ||
    !/^\/(?:private\/)?tmp\/mishop-native-[A-Za-z0-9._-]+\/[A-Za-z0-9._-]+\.json$/.test(
      profileFile,
    ) ||
    !origin ||
    !renderSecret ||
    !/^[a-zA-Z0-9_-]{32,128}$/.test(renderSecret) ||
    renderSecret === env.AUTH_SECRET
  )
    return null;
  try {
    const database = new URL(env.DATABASE_URL ?? "");
    const host = new URL(origin);
    if (
      database.protocol !== "mysql:" ||
      database.hostname !== "127.0.0.1" ||
      database.pathname !== "/mishop_test" ||
      !database.port ||
      database.port === "3306" ||
      host.origin !== origin ||
      host.protocol !== "http:" ||
      host.hostname !== "127.0.0.1" ||
      !host.port
    )
      return null;
  } catch {
    return null;
  }
  return { profileFile, origin, renderSecret };
}

export type NativeCheckoutConfig =
  | (NativeCheckoutTestConfig & { mode: "isolated_fixture" })
  | { mode: "local_development" }
  | { mode: "manual"; origin: string };
export function manualCheckoutOrigin(env: Record<string, string | undefined> = process.env) {
  try {
    const url = new URL(env.AUTH_URL ?? "");
    return url.protocol === "https:" && url.href === url.origin + "/" ? url.origin : null;
  } catch {
    return null;
  }
}

/** Local real-account checkout is deliberately separate from the isolated print
 * fixture. It allows local checkout in either Next runtime; simulation stays loopback-only, and
 * these orders never use real gateways or rendering. */
export function nativeCheckoutConfig(
  env: Record<string, string | undefined> = process.env,
): NativeCheckoutConfig | null {
  const fixture = nativeCheckoutTestConfig(env);
  if (fixture) return { ...fixture, mode: "isolated_fixture" };
  if (env.MISHOP_NATIVE_CHECKOUT_ENABLED === "true") {
    const origin = manualCheckoutOrigin(env);
    return origin &&
      env.MISHOP_NATIVE_CHECKOUT_TEST !== "1" &&
      env.MISHOP_PAYMENT_SIMULATION_ENABLED !== "true"
      ? { mode: "manual", origin }
      : null;
  }
  if (
    !["development", "production"].includes(env.NODE_ENV ?? "") ||
    env.VERCEL ||
    env.MISHOP_NATIVE_CHECKOUT_LOCAL !== "1" ||
    env.MISHOP_NATIVE_CHECKOUT_TEST === "1" ||
    env.MISHOP_PAYMENT_SIMULATION_ENABLED !== "true" ||
    [env.MISHOP_PAYMENT_ENABLED, env.MISHOP_WECHAT_PAY_ENABLED, env.MISHOP_ALIPAY_ENABLED].includes(
      "true",
    )
  )
    return null;
  try {
    const db = new URL(env.DATABASE_URL ?? "");
    if (
      db.protocol !== "mysql:" ||
      !["127.0.0.1", "localhost"].includes(db.hostname) ||
      db.pathname !== "/mishop"
    )
      return null;
  } catch {
    return null;
  }
  return { mode: "local_development" };
}
/** Real-account mutations require exact same-origin from loopback, not forwarded
 * headers or a remote checkout. Isolated fixtures retain their original contract. */
export function nativeCheckoutRequestAllowed(
  config: NativeCheckoutConfig | null,
  headers: Pick<Headers, "get">,
) {
  if (!config) return false;
  if (config.mode === "isolated_fixture") return true;
  const host = headers.get("host"),
    origin = headers.get("origin");
  if (!host || !origin || headers.get("sec-fetch-site") === "cross-site") return false;
  if (config.mode === "manual") return origin === config.origin && host === new URL(origin).host;
  try {
    const url = new URL(origin);
    return (
      url.origin === origin &&
      url.protocol === "http:" &&
      url.host === host &&
      ["127.0.0.1", "localhost", "[::1]"].includes(url.hostname)
    );
  } catch {
    return false;
  }
}
