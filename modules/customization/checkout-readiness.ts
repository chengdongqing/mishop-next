import "server-only";

/** Explicit development smoke only. No ordinary development/production database
 * may activate native checkout until verified payment + production rollout. */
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
