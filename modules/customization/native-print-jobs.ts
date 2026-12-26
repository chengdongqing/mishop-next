import "server-only";
import { createHash, randomUUID, timingSafeEqual } from "node:crypto";
import type { RowDataPacket } from "mysql2/promise";
import sharp from "sharp";
import { getDatabase } from "@/infrastructure/database";
import {
  customizationSnapshot,
  snapshotIdentity,
  validCustomization,
} from "@/modules/cart/customization";
import type { CustomizationSnapshot } from "@/types/customization";
import { hasNativeLocalTest } from "./native-local-test";
import { nativeCheckoutTestConfig } from "./checkout-readiness";
import {
  prepareNativeOrderPrintPlan,
  nativeSelectionDigest,
  nativeSnapshotDigest,
} from "./native-print-plan";
import type { PrintPlan } from "@pod/server/production/plan";
import { renderWithBrowser } from "@pod/server/production/browser-renderer";
import type { OrderPaidEvent } from "@pod/server/production/protocol";

type OrderLine = RowDataPacket & {
  order_id: number | string;
  order_item_id: number | string;
  product_id: number;
  sku_id: number;
  quantity: number;
  status: string;
  payment_time: Date | string | null;
  payment_order_number: string | null;
  line_key: string;
  customization: unknown;
};
type JobRow = RowDataPacket & {
  event_id: string;
  status: string;
  snapshot_digest: string;
  line_key: string;
  plan: unknown;
  proof: unknown;
};
const hash = (input: string | Buffer) => createHash("sha256").update(input).digest("hex");
const oid = (value: unknown) => {
  const n = Number(value);
  if (!Number.isSafeInteger(n) || n <= 0 || n > 2147483647)
    throw Error("Invalid native fixture ID");
  return n;
};
const parse = (value: unknown) =>
  typeof value === "string" ? (JSON.parse(value) as unknown) : value;
function checkedSnapshot(line: OrderLine) {
  if (
    line.status !== "pending_packing" ||
    !line.payment_time ||
    !line.payment_order_number?.startsWith("native-fixture-")
  )
    throw Error("Only explicitly simulated paid order may print");
  const snapshot = customizationSnapshot.parse(parse(line.customization)) as CustomizationSnapshot;
  if (
    hasNativeLocalTest(snapshot) ||
    !validCustomization(line.line_key, snapshot) ||
    snapshot.production?.kind !== "mishop.native-checkout" ||
    nativeSnapshotDigest(snapshot) !== line.line_key
  )
    throw Error("Missing trusted native order snapshot");
  return snapshot;
}
function eventFromLine(
  line: OrderLine,
  snapshot: CustomizationSnapshot,
  eventId: string,
): OrderPaidEvent {
  const productId = oid(line.product_id),
    skuId = oid(line.sku_id);
  const selection = snapshot.production?.selection;
  return {
    v: 1,
    eventId,
    type: "order.paid",
    occurredAt: new Date(line.payment_time!).toISOString(),
    orderId: oid(line.order_id),
    orderItemId: oid(line.order_item_id),
    hostProductId: productId,
    hostSkuId: skuId,
    quantity: oid(line.quantity),
    campaignId: productId,
    podProductId: productId,
    designRevision: snapshot.designRevision,
    customizationId: line.line_key.slice(0, 48),
    selectionDigest: nativeSelectionDigest(selection),
    snapshotDigest: nativeSnapshotDigest(snapshot),
  };
}
/** One manually requested, idempotent print proof for a synthetic paid item.
 * This does not update order/payment/shipping or execute any external provider. */
export async function runNativePrintJob(orderId: number, itemId: number) {
  const config = nativeCheckoutTestConfig();
  if (!config) throw Error("Native print smoke disabled outside isolated fixture");
  oid(orderId);
  oid(itemId);
  const pool = getDatabase().$client;
  const connection = await pool.getConnection();
  let event: OrderPaidEvent, snapshot: CustomizationSnapshot;
  try {
    await connection.beginTransaction();
    const [rows] = await connection.execute<OrderLine[]>(
      "SELECT o.id AS order_id,i.id AS order_item_id,i.product_id,i.sku_id,i.quantity,o.status,o.payment_time,o.payment_order_number,i.line_key,i.customization FROM orders o INNER JOIN order_items i ON i.order_id=o.id WHERE o.id=? AND i.id=? FOR UPDATE",
      [orderId, itemId],
    );
    if (rows.length !== 1) throw Error("Order item not found");
    const line = rows[0];
    snapshot = checkedSnapshot(line);
    const [jobs] = await connection.execute<JobRow[]>(
      "SELECT event_id,status,snapshot_digest,line_key,plan,proof FROM native_print_jobs WHERE order_id=? AND order_item_id=? FOR UPDATE",
      [orderId, itemId],
    );
    const existing = jobs[0];
    if (existing) {
      if (
        existing.snapshot_digest !== nativeSnapshotDigest(snapshot) ||
        existing.line_key !== line.line_key
      )
        throw Error("Existing print proof differs");
      if (existing.status === "outputs_reported") {
        await connection.commit();
        return parse(existing.proof);
      }
      throw Error(
        "Existing native print job is not completed; inspect rather than reprint automatically",
      );
    }
    const eventId = randomUUID();
    event = eventFromLine(line, snapshot, eventId);
    await connection.execute(
      "INSERT INTO native_print_jobs(event_id,order_id,order_item_id,snapshot_digest,line_key,status) VALUES(?,?,?,?,?,'accepted')",
      [eventId, orderId, itemId, event.snapshotDigest, line.line_key],
    );
    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
  try {
    const plan = await prepareNativeOrderPrintPlan(event!, snapshot!);
    const serialized = JSON.stringify(plan);
    if (Buffer.byteLength(serialized) > 24 * 1024 * 1024) throw Error("Print plan exceeds maximum");
    await pool.execute(
      "UPDATE native_print_jobs SET plan=?,status='rendering' WHERE event_id=? AND status='accepted'",
      [serialized, event!.eventId],
    );
    const images = await renderWithBrowser(
      { podOrigin: config.origin, renderSecret: config.renderSecret },
      plan,
      process.env.CHROME_EXECUTABLE ||
        "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    );
    const verified = [];
    for (const region of plan.regions) {
      const raw = images.get(region.printAreaId);
      if (!raw || raw.length > 100 * 1024 * 1024) throw Error("Missing or too large output");
      const image = sharp(raw, { limitInputPixels: 40_000_000 });
      const meta = await image.metadata();
      if (meta.format !== "png" || meta.width !== region.widthPx || meta.height !== region.heightPx)
        throw Error("Raster dimensions differ from approved profile");
      const bytes = await image.png().withMetadata({ density: region.dpi }).toBuffer();
      const check = await sharp(bytes, { limitInputPixels: 40_000_000 }).metadata();
      if (
        check.format !== "png" ||
        check.width !== region.widthPx ||
        check.height !== region.heightPx ||
        check.density !== region.dpi ||
        bytes.length > 100 * 1024 * 1024
      )
        throw Error("Final PNG metadata differs");
      verified.push({
        printAreaId: region.printAreaId,
        artworkId: region.artworkId,
        templateId: region.templateId,
        widthPx: region.widthPx,
        heightPx: region.heightPx,
        dpi: region.dpi,
        sha256: hash(bytes),
        mime: "image/png",
        bytes,
      });
    }
    const proof = {
      kind: "mishop.native-print-proof",
      version: 1,
      eventId: event!.eventId,
      orderId,
      itemId,
      snapshotDigest: event!.snapshotDigest,
      status: "outputs_reported",
      mockFulfillment: true,
      outputs: verified.map(({ bytes, ...region }) => ({ ...region, bytes: bytes.length })),
    };
    const tx = await pool.getConnection();
    try {
      await tx.beginTransaction();
      const [current] = await tx.execute<OrderLine[]>(
        "SELECT o.id AS order_id,i.id AS order_item_id,i.product_id,i.sku_id,i.quantity,o.status,o.payment_time,o.payment_order_number,i.line_key,i.customization FROM orders o INNER JOIN order_items i ON i.order_id=o.id WHERE o.id=? AND i.id=? FOR UPDATE",
        [orderId, itemId],
      );
      if (
        !current[0] ||
        snapshotIdentity(checkedSnapshot(current[0])) !== snapshotIdentity(snapshot!)
      )
        throw Error("Order snapshot changed");
      const [jobs] = await tx.execute<JobRow[]>(
        "SELECT event_id,status,snapshot_digest,line_key,plan,proof FROM native_print_jobs WHERE event_id=? FOR UPDATE",
        [event!.eventId],
      );
      if (
        jobs[0]?.status !== "rendering" ||
        jobs[0].snapshot_digest !== event!.snapshotDigest ||
        verified.length !== plan.regions.length
      )
        throw Error("Print job changed");
      for (const output of verified)
        await tx.execute(
          "INSERT INTO native_print_outputs(event_id,print_area_id,artwork_id,template_id,sha256,width_px,height_px,dpi,mime,bytes) VALUES(?,?,?,?,?,?,?,?,?,?)",
          [
            event!.eventId,
            output.printAreaId,
            output.artworkId,
            output.templateId,
            output.sha256,
            output.widthPx,
            output.heightPx,
            output.dpi,
            output.mime,
            output.bytes,
          ],
        );
      await tx.execute(
        "UPDATE native_print_jobs SET status='outputs_reported',proof=? WHERE event_id=?",
        [JSON.stringify(proof), event!.eventId],
      );
      await tx.commit();
    } catch (error) {
      await tx.rollback();
      throw error;
    } finally {
      tx.release();
    }
    return proof;
  } catch (error) {
    await pool.execute(
      "UPDATE native_print_jobs SET status='failed',failure_code='render_or_validation_failed' WHERE event_id=? AND status IN ('accepted','rendering')",
      [event!.eventId],
    );
    throw error;
  }
}
export async function readNativeRenderPlan(
  eventId: string,
  providedSecret: string | null,
  host: string | null,
): Promise<PrintPlan | null> {
  const config = nativeCheckoutTestConfig();
  if (
    !config ||
    !providedSecret ||
    host !== new URL(config.origin).host ||
    !/^[0-9a-f-]{36}$/i.test(eventId)
  )
    return null;
  const expected = Buffer.from(config.renderSecret),
    actual = Buffer.from(providedSecret);
  if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) return null;
  const [rows] = await getDatabase().$client.execute<JobRow[]>(
    "SELECT event_id,status,snapshot_digest,line_key,plan,proof FROM native_print_jobs WHERE event_id=? AND status='rendering'",
    [eventId],
  );
  if (!rows[0]?.plan) return null;
  const plan = parse(rows[0].plan) as PrintPlan;
  if (plan.event?.eventId !== eventId || plan.event.snapshotDigest !== rows[0].snapshot_digest)
    return null;
  // Candidate render rows are accepted only in the explicit isolated test
  // harness. The existing test checkout config above already binds loopback
  // mishop_test/secret; production and normal local DB remain closed.
  if (
    plan.renderProfile !== undefined &&
    (plan.renderProfile !== "native-static-experimental-v1" ||
      process.env.MISHOP_NATIVE_STATIC_PARITY_TEST !== "1")
  )
    return null;
  return plan;
}
