import Decimal from "decimal.js";

/** Compare the newly verified server price with what the buyer actually sees.
 * A client estimate is only a confirmation baseline, never a price authority. */
export function matchesDisplayedNativePrice(
  authoritativeUnit: string,
  displayed: { quotedUnit?: string; baseUnit: string; estimate: number },
) {
  try {
    const shown =
      displayed.quotedUnit ?? new Decimal(displayed.baseUnit).add(displayed.estimate).toFixed(2);
    return new Decimal(authoritativeUnit).eq(shown);
  } catch {
    return false;
  }
}
