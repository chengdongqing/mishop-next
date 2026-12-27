import { maskPhone } from "@/lib/utils";

type Snapshot = {
  recipientName: string | null;
  recipientPhone: string | null;
  recipientAddress: string | null;
};
export function hasCompleteRecipient(snapshot: Snapshot) {
  return Boolean(
    snapshot.recipientName?.trim() &&
    snapshot.recipientPhone?.trim() &&
    snapshot.recipientAddress?.trim(),
  );
}

// Contact details belong to the order snapshot, not the customer's current address book.
export function orderRecipient(
  snapshot: Snapshot,
  grant: { canFulfillOrders: boolean; canShipOrders: boolean },
) {
  const canRead = grant.canFulfillOrders || grant.canShipOrders;
  const phone = snapshot.recipientPhone?.trim();
  return {
    recipientPhone: phone && phone.length >= 7 ? maskPhone(phone) : "—",
    recipient: canRead
      ? {
          name: snapshot.recipientName?.trim() || "",
          phone: phone || "",
          address: snapshot.recipientAddress?.trim() || "",
          complete: hasCompleteRecipient(snapshot),
        }
      : null,
  };
}
