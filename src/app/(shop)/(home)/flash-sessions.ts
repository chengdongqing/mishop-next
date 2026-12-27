import type { FlashOffer } from "@/modules/flash-sale/read";

/** Client-side boundary handling complements the batched server selection.
 * Preserve server order and discard expired rows even if a short cache
 * response arrived across the exact deadline. */
export function visibleFlashSessions(offers: FlashOffer[], now: number) {
  const groups = new Map<number, FlashOffer[]>();
  for (const offer of offers) {
    if (offer.endsAt <= now) continue;
    const group = groups.get(offer.sessionId);
    if (group) group.push(offer);
    else groups.set(offer.sessionId, [offer]);
  }
  const sorted = [...groups.values()].sort(
    (a, b) => a[0].startsAt - b[0].startsAt || a[0].sessionId - b[0].sessionId,
  );
  const active = sorted.filter(([event]) => event.startsAt <= now);
  return active.length ? active : sorted.slice(0, 1);
}

export function selectedFlashSession(groups: FlashOffer[][], preferred: number | null) {
  return groups.find(([event]) => event.sessionId === preferred) ?? groups[0] ?? [];
}

export function nextFlashBoundary(offers: FlashOffer[], now: number): number | undefined {
  const upcoming = offers.flatMap((offer) => [offer.startsAt, offer.endsAt]).filter((n) => n > now);
  return upcoming.length ? Math.min(...upcoming) : undefined;
}
