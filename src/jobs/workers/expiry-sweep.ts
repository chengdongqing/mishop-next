export const expiryPageSize = 100;
/** Keyset pagination should advance even when an individual provider cancellation
 * is ambiguous. Retry earlier blocked IDs only after reaching the tail. */
export function nextExpiryCursor(
  rows: readonly { id: number }[],
  previous: number,
  stopped = false,
) {
  if (stopped) return previous;
  return rows.length < expiryPageSize ? 0 : rows[rows.length - 1].id;
}
