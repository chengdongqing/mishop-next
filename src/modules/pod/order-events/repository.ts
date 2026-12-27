import { randomUUID } from "node:crypto";
import { eq, sql } from "drizzle-orm";
import { z } from "zod";
import type { Database, Transaction } from "@/infrastructure/database";
import { orderItems, orders, orderEvents } from "@/lib/schema";
import { OrderStatus } from "@/enums/order";
import { snapshotIdentity, validCustomization } from "@/modules/cart/customization";
import type { CustomizationSnapshot } from "@/types/customization";
import {
  digest,
  eventSchema,
  validTransition,
  type OrderPaidEvent,
  type ProductionCallback,
  type ProductionState,
} from "./protocol";

export class EventError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
  }
}
type ResultHeader = { affectedRows: number };
const changed = (value: unknown) => (value as ResultHeader).affectedRows;
const rows = <T>(value: unknown) => value as T[];
function json(value: unknown) {
  return typeof value === "string" ? JSON.parse(value) : value;
}
const schemaChecks = new WeakMap<Database, Promise<void>>();
export async function assertOutboxSchema(database: Database) {
  let checked = schemaChecks.get(database);
  if (!checked) {
    checked = (async () => {
      const [result] = await database.execute(
        sql`SELECT TABLE_NAME name FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME IN ('pod_order_outbox','pod_order_callbacks','pod_order_event_nonces')`,
      );
      if (rows<{ name: string }>(result).length !== 3)
        throw new EventError(503, "event schema not ready");
    })();
    schemaChecks.set(database, checked);
    checked.catch(() => schemaChecks.delete(database));
  }
  await checked;
}
async function consumeNonce(tx: Transaction, nonce: string, now: number) {
  const key = digest("pod-event-request:" + nonce);
  await tx.execute(
    sql`DELETE FROM pod_order_event_nonces WHERE expires_at <= CURRENT_TIMESTAMP(3) LIMIT 200`,
  );
  const [result] = await tx.execute(
    sql`INSERT IGNORE INTO pod_order_event_nonces (nonce_hash,expires_at) VALUES (${key},${new Date((now + 121) * 1000)})`,
  );
  if (changed(result) !== 1) throw new EventError(409, "replayed request");
}
type IdentityLine = {
  id: number;
  productId: number;
  skuId: number;
  quantity: number;
  lineKey: string;
  customization: CustomizationSnapshot | null;
};
const referenceSchema = z
  .object({
    kind: z.literal("native-buyer-reference"),
    status: z.literal("validated-preview"),
    checkoutAllowed: z.literal(false),
    hostProductId: z.number().int().positive(),
    hostSkuId: z.number().int().positive(),
    customizationId: z.string().regex(/^[a-f0-9]{48}$/),
    selectionDigest: z.string().regex(/^[a-f0-9]{64}$/),
    snapshotDigest: z.string().regex(/^[a-f0-9]{64}$/),
  })
  .passthrough();
/** A reference is meaningful only if trusted checkout previously persisted
 * the validated POD receipt. Preview references are accepted here solely for
 * the explicitly isolated synthetic transition; no real checkout is enabled.
 */
export function buildPaidEvent(
  orderId: number,
  line: IdentityLine,
  occurredAt: string,
): OrderPaidEvent | null {
  if (!line.lineKey) {
    if (line.customization) throw new EventError(409, "invalid immutable line");
    return null;
  }
  const snapshot = line.customization;
  if (
    !snapshot ||
    !validCustomization(line.lineKey, snapshot) ||
    digest(snapshotIdentity(snapshot)) !== line.lineKey
  )
    throw new EventError(409, "invalid immutable line");
  const reference = referenceSchema.safeParse(snapshot.production);
  if (
    !reference.success ||
    reference.data.hostProductId !== line.productId ||
    reference.data.hostSkuId !== line.skuId
  )
    throw new EventError(409, "POD customization reference unavailable");
  const r = reference.data;
  return eventSchema.parse({
    v: 1,
    eventId: randomUUID(),
    type: "order.paid",
    occurredAt,
    orderId,
    orderItemId: line.id,
    hostProductId: line.productId,
    hostSkuId: line.skuId,
    quantity: line.quantity,
    campaignId: snapshot.campaignId,
    podProductId: snapshot.podProductId,
    designRevision: snapshot.designRevision,
    customizationId: r.customizationId,
    selectionDigest: r.selectionDigest,
    snapshotDigest: r.snapshotDigest,
  });
}
/** Called only within a trusted payment-confirmation transaction, never
 * from the existing demo payment HTTP route. Caller has locked/updated order. */
export async function stagePaidPodEvents(tx: Transaction, orderId: number) {
  // This release has no verified production payment provider nor complete
  // print certification. Only the isolated fixture is allowed to stage.
  if (process.env.NODE_ENV !== "test" || process.env.MISHOP_POD_EVENT_DB_TEST !== "1")
    throw new EventError(403, "production staging disabled");
  const [order] = await tx
    .select({ status: orders.status, paymentTime: orders.paymentTime })
    .from(orders)
    .where(eq(orders.id, orderId))
    .for("update");
  const [log] = await tx
    .select({ paymentAt: orderEvents.paymentAt })
    .from(orderEvents)
    .where(eq(orderEvents.orderId, orderId));
  if (order?.status !== OrderStatus.PENDING_PACKING || !order.paymentTime || !log?.paymentAt)
    throw new EventError(409, "order payment is not confirmed");
  const lines = await tx
    .select({
      id: orderItems.id,
      productId: orderItems.productId,
      skuId: orderItems.skuId,
      quantity: orderItems.quantity,
      lineKey: orderItems.lineKey,
      customization: orderItems.customization,
    })
    .from(orderItems)
    .where(eq(orderItems.orderId, orderId))
    .orderBy(orderItems.id);
  const result: OrderPaidEvent[] = [];
  for (const line of lines) {
    const event = buildPaidEvent(orderId, line, order.paymentTime.toISOString());
    if (!event) continue;
    const [existingRows] = await tx.execute(
      sql`SELECT payload,host_snapshot_digest hostSnapshotDigest FROM pod_order_outbox WHERE order_item_id=${line.id} AND event_type='order.paid' FOR UPDATE`,
    );
    const existing = rows<{ payload: unknown; hostSnapshotDigest: string }>(existingRows)[0];
    const hostSnapshotDigest = digest(snapshotIdentity(line.customization));
    if (existing) {
      const stored = eventSchema.parse(json(existing.payload));
      if (
        existing.hostSnapshotDigest !== hostSnapshotDigest ||
        JSON.stringify({ ...stored, eventId: event.eventId }) !== JSON.stringify(event)
      )
        throw new EventError(409, "existing event identity mismatch");
      result.push(stored);
      continue;
    }
    await tx.execute(sql`INSERT INTO pod_order_outbox (event_id,order_id,order_item_id,event_type,customization_id,design_revision,selection_digest,snapshot_digest,host_snapshot_digest,payload)
      VALUES (${event.eventId},${event.orderId},${event.orderItemId},${event.type},${event.customizationId},${event.designRevision},${event.selectionDigest},${event.snapshotDigest},${hostSnapshotDigest},${JSON.stringify(event)})`);
    result.push(event);
  }
  return result;
}
export async function claimPodEvent(database: Database, nonce: string, now: number) {
  await assertOutboxSchema(database);
  return database.transaction(async (tx) => {
    await consumeNonce(tx, nonce, now);
    await tx.execute(
      sql`UPDATE pod_order_outbox SET delivery_state='exhausted',lease_until=NULL WHERE delivery_state='leased' AND lease_until<=CURRENT_TIMESTAMP(3) AND attempts>=8 LIMIT 100`,
    );
    const [result] = await tx.execute(
      sql`SELECT event_id eventId,payload FROM pod_order_outbox WHERE attempts<8 AND (delivery_state='pending' OR (delivery_state='leased' AND lease_until<=CURRENT_TIMESTAMP(3))) ORDER BY created_at,event_id LIMIT 1 FOR UPDATE SKIP LOCKED`,
    );
    const row = rows<{ eventId: string; payload: unknown }>(result)[0];
    if (!row) return null;
    const event = eventSchema.parse(json(row.payload));
    if (event.eventId !== row.eventId) throw new EventError(503, "event identity invalid");
    const [updated] = await tx.execute(
      sql`UPDATE pod_order_outbox SET delivery_state='leased',attempts=attempts+1,lease_until=DATE_ADD(CURRENT_TIMESTAMP(3), INTERVAL 60 SECOND) WHERE event_id=${row.eventId}`,
    );
    if (changed(updated) !== 1) throw new EventError(409, "event lease failed");
    return event;
  });
}
type EventRow = {
  payload: unknown;
  attempts: number;
  productionState: ProductionState;
  sequence: number;
};
export async function applyProductionCallback(
  database: Database,
  nonce: string,
  now: number,
  value: ProductionCallback,
) {
  await assertOutboxSchema(database);
  return database.transaction(async (tx) => {
    await consumeNonce(tx, nonce, now);
    const [result] = await tx.execute(
      sql`SELECT payload,attempts,production_state productionState,sequence FROM pod_order_outbox WHERE event_id=${value.eventId} FOR UPDATE`,
    );
    const row = rows<EventRow>(result)[0];
    if (!row || row.attempts < 1) throw new EventError(404, "event not dispatched");
    const event = eventSchema.parse(json(row.payload));
    if (
      event.eventId !== value.eventId ||
      event.customizationId !== value.customizationId ||
      event.designRevision !== value.designRevision ||
      event.selectionDigest !== value.selectionDigest ||
      event.snapshotDigest !== value.snapshotDigest
    )
      throw new EventError(409, "callback identity mismatch");
    const content = JSON.stringify(value),
      bodyDigest = digest(content);
    if (value.sequence <= row.sequence) {
      const [old] = await tx.execute(
        sql`SELECT body_digest bodyDigest FROM pod_order_callbacks WHERE event_id=${value.eventId} AND sequence=${value.sequence}`,
      );
      if (rows<{ bodyDigest: string }>(old)[0]?.bodyDigest !== bodyDigest)
        throw new EventError(409, "conflicting callback");
      return { duplicate: true };
    }
    if (!validTransition(row.productionState, row.sequence, value))
      throw new EventError(409, "invalid status transition");
    await tx.execute(
      sql`INSERT INTO pod_order_callbacks (event_id,sequence,body_digest,payload) VALUES (${value.eventId},${value.sequence},${bodyDigest},${content})`,
    );
    const [updated] = await tx.execute(
      sql`UPDATE pod_order_outbox SET delivery_state='delivered',lease_until=NULL,production_state=${value.status},sequence=${value.sequence},outputs=${value.outputs ? JSON.stringify(value.outputs) : null},failure_code=${value.failureCode ?? null} WHERE event_id=${value.eventId} AND sequence=${row.sequence}`,
    );
    if (changed(updated) !== 1) throw new EventError(409, "callback update failed");
    return { duplicate: false };
  });
}
