import type { FlashOffer } from "./read";
const entries = new Map<string, { at: number; result: Promise<FlashOffer[]> }>();
let inflight = 0;
export async function coalescedFlashOffers(key: string, load: () => Promise<FlashOffer[]>) {
  const now = Date.now();
  let entry = entries.get(key);
  if (!entry || now - entry.at >= 1000) {
    if (inflight >= 16) return [];
    if (entries.size >= 256) {
      for (const k of entries.keys()) {
        entries.delete(k);
        break;
      }
    }
    inflight++;
    const pending = load()
      .catch((error) => {
        if (entries.get(key)?.result === pending) entries.delete(key);
        throw error;
      })
      .finally(() => inflight--);
    entry = { at: now, result: pending };
    entries.set(key, entry);
  }
  const rows = await entry.result;
  const delta = Math.max(0, Date.now() - entry.at);
  // A held response has the original authoritative stock but current approximate server time.
  return rows.map((row) => ({ ...row, serverNow: row.serverNow + delta }));
}
