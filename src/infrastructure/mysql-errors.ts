function hasCode(error: unknown, code: string): boolean {
  // Drizzle wraps driver errors in cause. Stop if a wrapper repeats.
  const seen = new Set<object>();
  while (error && typeof error === "object" && !seen.has(error)) {
    if ("code" in error && error.code === code) return true;
    seen.add(error);
    error = "cause" in error ? error.cause : undefined;
  }
  return false;
}

export const isMissingMysqlTable = (error: unknown) => hasCode(error, "ER_NO_SUCH_TABLE");
export const isDuplicateMysqlKey = (error: unknown) => hasCode(error, "ER_DUP_ENTRY");
