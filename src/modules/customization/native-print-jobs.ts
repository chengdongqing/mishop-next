import "server-only";
import { createHash, createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import type { RowDataPacket } from "mysql2/promise";
import sharp from "sharp";
import { getDatabase } from "@/infrastructure/database";
import {
  customizationSnapshot,
  snapshotIdentity,
  validCustomization,
} from "@/modules/cart/customization";
import type { CustomizationSnapshot } from "@/types/customization";
import { hasNativeLocalTest, localTestPrintEligible } from "./native-local-test";
import {
  nativeCheckoutTestConfig,
  manualCheckoutOrigin,
  nativeCheckoutRequestAllowed,
} from "./checkout-mode";
import { isManualNativeOrderLine, isLocalTestNativeOrderLine } from "./manual-order-line";
import {
  paidPrintStatus,
  localTestPrintEnabled,
  localTestPrintMutation,
  localPrintReceipt,
  verifiedPrintReceipt,
} from "./order-print-policy";
import { isPrintFailure, type PrintFailure } from "./order-print-errors";
import { nativePrintDiagnostic } from "./customization-checkout";
import {
  prepareNativeOrderPrintPlan,
  prepareLocalTestOrderPrintPlan,
  prepareManualOrderPrintPlan,
  nativeSelectionDigest,
  nativeSnapshotDigest,
} from "./native-print-plan";
import type { PrintPlan } from "@pod/server/production/plan";
import { BrowserRenderFailure, renderWithBrowser } from "@pod/server/production/browser-renderer";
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
function checkedSnapshot(line: OrderLine, manual: boolean, localTest = false) {
  if (
    (manual ? !paidPrintStatus(line.status) : line.status !== "pending_packing") ||
    !line.payment_time ||
    !line.payment_order_number ||
    (!manual && !line.payment_order_number.startsWith("native-fixture-"))
  )
    throw Error("Order is not eligible for production files");
  const snapshot = customizationSnapshot.parse(parse(line.customization)) as CustomizationSnapshot;
  if (
    hasNativeLocalTest(snapshot) !== localTest ||
    !validCustomization(line.line_key, snapshot) ||
    snapshot.production?.kind !== "mishop.native-checkout" ||
    nativeSnapshotDigest(snapshot) !== line.line_key
  )
    throw Error("Missing trusted native order snapshot");
  if (
    manual &&
    !localTest &&
    !isManualNativeOrderLine(line.line_key, snapshot, line.product_id, line.sku_id)
  )
    throw Error("Invalid manual production snapshot");
  if (
    localTest &&
    (!isLocalTestNativeOrderLine(line.line_key, snapshot, line.product_id, line.sku_id) ||
      !localTestPrintEligible(snapshot.production?.localTest))
  )
    throw Error("Local test print profile is not verified");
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
function manualRendererConfig(env: Record<string, string | undefined> = process.env) {
  const origin = env.MISHOP_NATIVE_RENDER_ORIGIN;
  const renderSecret = env.MISHOP_NATIVE_RENDER_SECRET;
  if (
    !origin ||
    !renderSecret ||
    !/^[a-zA-Z0-9_-]{32,128}$/.test(renderSecret) ||
    renderSecret === env.AUTH_SECRET ||
    renderSecret === env.MISHOP_NATIVE_TEST_RENDER_SECRET
  )
    return null;
  try {
    const url = new URL(origin);
    return url.origin === origin &&
      url.protocol === "http:" &&
      url.hostname === "127.0.0.1" &&
      url.port
      ? { origin, renderSecret }
      : null;
  } catch {
    return null;
  }
}

// Domain-separated private credential, consistent across Next route/action
// workers, available only in the explicitly local test environment.
function localTestRendererConfig() {
  if (!localTestPrintEnabled() || !process.env.AUTH_SECRET) return null;
  const port = Number(process.env.PORT || "3000");
  if (!Number.isSafeInteger(port) || port < 1024 || port > 65535) return null;
  const origin = `http://localhost:${port}`;
  return {
    origin,
    renderSecret: createHmac("sha256", process.env.AUTH_SECRET)
      .update("mishop-local-test-print-v1:" + origin)
      .digest("hex"),
  };
}

export function nativePrintFailure(error: unknown): PrintFailure {
  if (!(error instanceof Error)) return "unknown";
  if (error instanceof BrowserRenderFailure && isPrintFailure(error.code)) return error.code;
  const message = error.message;
  if (message === "Order files are unavailable") return "permission";
  if (
    message === "Manual test printing is unavailable" ||
    message === "Local test printing is unavailable"
  )
    return "request";
  if (message.includes("payment is required") || message.includes("simulated receipt is required"))
    return "receipt";
  if (
    message === "Order is not eligible for production files" ||
    message === "Order item not found"
  )
    return "order_state";
  if (
    message === "Native renderer is not configured" ||
    message === "explicit local Chromium executable required"
  )
    return "renderer_config";
  if (message.startsWith("browserType.launch:") || message === "Native Chromium launch failed")
    return "renderer_launch";
  if (
    message === "Native rendering failed" ||
    message === "private native render route unavailable"
  )
    return "renderer_response";
  if (
    message === "Raster dimensions differ from approved profile" ||
    message === "Final PNG metadata differs" ||
    message === "Missing or too large output"
  )
    return "output_dimensions";
  if (message === "Production job is already running") return "busy";
  if (message.includes("snapshot") || message.includes("proof differs")) return "snapshot";
  const diagnostic = nativePrintDiagnostic(error).split(" ")[0];
  if (isPrintFailure(diagnostic)) return diagnostic;
  if (/^(asset_|buyer_upload_|font_asset|raster_asset)/.test(diagnostic)) return "asset";
  if (diagnostic !== "unknown") return "unsupported_design";
  return "unknown";
}

type PrintConnection = Awaited<
  ReturnType<ReturnType<typeof getDatabase>["$client"]["getConnection"]>
>;

async function assertManualPrintAccess(connection: PrintConnection, actorId: number) {
  const [grant] = await connection.execute<RowDataPacket[]>(
    "SELECT 1 FROM admin_readers WHERE user_id=? AND can_read_orders=1 AND can_fulfill_orders=1 FOR SHARE",
    [actorId],
  );
  if (grant.length !== 1) throw Error("Order files are unavailable");
}

async function assertVerifiedPayment(
  connection: PrintConnection,
  orderId: number,
  localTest = false,
) {
  const receipt = localTest ? localPrintReceipt : `p.state='paid' AND ${verifiedPrintReceipt}`;
  const [payment] = await connection.execute<RowDataPacket[]>(
    `SELECT p.id FROM payment_attempts p JOIN orders o ON o.id=p.order_id WHERE p.order_id=? AND ${receipt}`,
    [orderId],
  );
  if (payment.length !== 1)
    throw Error(
      localTest ? "Verified simulated receipt is required" : "Verified payment is required",
    );
}

/** Explicit operator request or isolated smoke. Never changes fulfillment. */
export async function runNativePrintJob(
  orderId: number,
  itemId: number,
  actorId?: number,
  request?: Pick<Headers, "get">,
  regenerate = false,
) {
  const manual = actorId !== undefined;
  let config = manual ? manualRendererConfig() : nativeCheckoutTestConfig();
  let localTest = false;
  if (!manual && !config) throw Error("Native renderer is not configured");
  oid(orderId);
  oid(itemId);
  const pool = getDatabase().$client;
  const connection = await pool.getConnection();
  let event: OrderPaidEvent, snapshot: CustomizationSnapshot;
  let previous: Pick<JobRow, "plan" | "proof"> | undefined;
  try {
    await connection.beginTransaction();
    if (manual) await assertManualPrintAccess(connection, actorId);
    const [rows] = await connection.execute<OrderLine[]>(
      "SELECT o.id AS order_id,i.id AS order_item_id,i.product_id,i.sku_id,i.quantity,o.status,o.payment_time,o.payment_order_number,i.line_key,i.customization FROM orders o INNER JOIN order_items i ON i.order_id=o.id WHERE o.id=? AND i.id=? FOR UPDATE",
      [orderId, itemId],
    );
    if (rows.length !== 1) throw Error("Order item not found");
    const line = rows[0];
    localTest =
      manual &&
      hasNativeLocalTest(
        customizationSnapshot.parse(parse(line.customization)) as CustomizationSnapshot,
      );
    if (localTest) {
      if (!localTestPrintMutation(request)) throw Error("Local test printing is unavailable");
      config = localTestRendererConfig();
    }
    if (regenerate && !localTest) throw Error("Local test printing is unavailable");
    if (manual && !localTest && request) {
      const origin = manualCheckoutOrigin();
      if (!origin || !nativeCheckoutRequestAllowed({ mode: "manual", origin }, request))
        throw Error("Manual test printing is unavailable");
    }
    if (!config) throw Error("Native renderer is not configured");
    if (manual) await assertVerifiedPayment(connection, orderId, localTest);
    snapshot = checkedSnapshot(line, manual, localTest);
    if (
      manual &&
      (snapshot.production?.profile === null ||
        (snapshot.production?.manualPrintIssue &&
          snapshot.production.manualPrintIssue !== "source_resolution"))
    )
      throw Error("Order requires manual production");
    const [jobs] = await connection.execute<JobRow[]>(
      "SELECT event_id,status,snapshot_digest,line_key,plan,proof FROM native_print_jobs WHERE order_id=? AND order_item_id=? FOR UPDATE",
      [orderId, itemId],
    );
    const existing = jobs[0];
    let eventId: string;
    if (existing) {
      if (
        existing.snapshot_digest !== nativeSnapshotDigest(snapshot) ||
        existing.line_key !== line.line_key
      )
        throw Error("Existing print proof differs");
      if (existing.status === "outputs_reported") {
        const proof = parse(existing.proof) as { testOnly?: boolean } | null;
        if (!!proof?.testOnly !== localTest) throw Error("Existing proof category differs");
        if (!regenerate) {
          await connection.commit();
          return proof;
        }
        previous = { plan: existing.plan, proof: existing.proof };
        eventId = existing.event_id;
        await connection.execute(
          "UPDATE native_print_jobs SET status='accepted',failure_code=NULL WHERE event_id=? AND status='outputs_reported'",
          [eventId],
        );
      } else {
        if (!manual || existing.status !== "failed")
          throw Error("Production job is already running");
        eventId = existing.event_id;
        await connection.execute(
          "UPDATE native_print_jobs SET status='accepted',plan=NULL,failure_code=NULL WHERE event_id=? AND status='failed'",
          [eventId],
        );
      }
    } else {
      eventId = randomUUID();
      await connection.execute(
        "INSERT INTO native_print_jobs(event_id,order_id,order_item_id,snapshot_digest,line_key,status) VALUES(?,?,?,?,?,'accepted')",
        [eventId, orderId, itemId, nativeSnapshotDigest(snapshot), line.line_key],
      );
    }
    event = eventFromLine(line, snapshot, eventId);
    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
  try {
    const plan = localTest
      ? await prepareLocalTestOrderPrintPlan(event!, snapshot!)
      : manual
        ? await prepareManualOrderPrintPlan(event!, snapshot!)
        : await prepareNativeOrderPrintPlan(event!, snapshot!);
    const serialized = JSON.stringify(plan);
    if (Buffer.byteLength(serialized) > 24 * 1024 * 1024) throw Error("Print plan exceeds maximum");
    await pool.execute(
      "UPDATE native_print_jobs SET plan=?,status='rendering' WHERE event_id=? AND status='accepted'",
      [serialized, event!.eventId],
    );
    const images = await renderWithBrowser(
      { podOrigin: config!.origin, renderSecret: config!.renderSecret },
      plan,
      process.env.CHROME_EXECUTABLE ||
        "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    ).catch((error: unknown) => {
      if (error instanceof BrowserRenderFailure) throw error;
      const category = nativePrintFailure(error);
      if (category === "renderer_config" || category === "renderer_launch") throw error;
      throw Error("Native rendering failed");
    });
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
      mockFulfillment: !manual || localTest,
      ...(localTest ? { testOnly: true } : {}),
      ...(plan.qualityWarnings?.length ? { qualityWarnings: plan.qualityWarnings } : {}),
      outputs: verified.map(({ bytes, ...region }) => ({ ...region, bytes: bytes.length })),
    };
    const tx = await pool.getConnection();
    try {
      await tx.beginTransaction();
      if (manual) await assertManualPrintAccess(tx, actorId);
      const [current] = await tx.execute<OrderLine[]>(
        "SELECT o.id AS order_id,i.id AS order_item_id,i.product_id,i.sku_id,i.quantity,o.status,o.payment_time,o.payment_order_number,i.line_key,i.customization FROM orders o INNER JOIN order_items i ON i.order_id=o.id WHERE o.id=? AND i.id=? FOR UPDATE",
        [orderId, itemId],
      );
      if (
        !current[0] ||
        snapshotIdentity(checkedSnapshot(current[0], manual, localTest)) !==
          snapshotIdentity(snapshot!)
      )
        throw Error("Order snapshot changed");
      if (localTest && !localTestPrintMutation(request))
        throw Error("Local test printing is unavailable");
      if (manual) await assertVerifiedPayment(tx, orderId, localTest);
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
          "INSERT INTO native_print_outputs(event_id,print_area_id,artwork_id,template_id,sha256,width_px,height_px,dpi,mime,bytes) VALUES(?,?,?,?,?,?,?,?,?,?)" +
            (previous
              ? " ON DUPLICATE KEY UPDATE artwork_id=VALUES(artwork_id),template_id=VALUES(template_id),sha256=VALUES(sha256),width_px=VALUES(width_px),height_px=VALUES(height_px),dpi=VALUES(dpi),mime=VALUES(mime),bytes=VALUES(bytes)"
              : ""),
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
    if (previous) {
      // The prior output rows are replaced only in the final successful transaction.
      await pool.execute(
        "UPDATE native_print_jobs SET status='outputs_reported',plan=?,proof=?,failure_code=NULL WHERE event_id=? AND status IN ('accepted','rendering')",
        [
          JSON.stringify(parse(previous.plan)),
          JSON.stringify(parse(previous.proof)),
          event!.eventId,
        ],
      );
    } else {
      await pool.execute(
        "UPDATE native_print_jobs SET status='failed',failure_code=? WHERE event_id=? AND status IN ('accepted','rendering')",
        [manual ? nativePrintFailure(error) : "render_or_validation_failed", event!.eventId],
      );
    }
    throw error;
  }
}
export async function readNativeRenderPlan(
  eventId: string,
  providedSecret: string | null,
  host: string | null,
): Promise<PrintPlan | null> {
  if (!providedSecret || !/^[0-9a-f-]{36}$/i.test(eventId)) return null;
  const actual = Buffer.from(providedSecret);
  const fixture = nativeCheckoutTestConfig();
  const manual = manualRendererConfig();
  const local = localTestRendererConfig();
  const matches = (config: { origin: string; renderSecret: string } | null) => {
    if (!config || host !== new URL(config.origin).host) return false;
    const expected = Buffer.from(config.renderSecret);
    return expected.length === actual.length && timingSafeEqual(expected, actual);
  };
  const fixtureAllowed = matches(fixture);
  const localAllowed = matches(local);
  if (!fixtureAllowed && !localAllowed && !matches(manual)) return null;
  const marker = "JSON_CONTAINS_PATH(i.customization,'one','$.production.localTest')";
  const mode = localAllowed
    ? `(JSON_UNQUOTE(JSON_EXTRACT(i.customization,'$.production.localTest.printStatus'))='verified' OR (JSON_UNQUOTE(JSON_EXTRACT(i.customization,'$.production.localTest.printStatus'))='blocked' AND JSON_UNQUOTE(JSON_EXTRACT(i.customization,'$.production.localTest.reason')) IN ('source_resolution','text_effects','text_blank')))
       AND EXISTS (SELECT 1 FROM payment_attempts p WHERE ${localPrintReceipt})`
    : `IFNULL(${marker},0)=0 AND IFNULL(JSON_UNQUOTE(JSON_EXTRACT(i.customization,'$.production.fulfillment'))='manual',0)=${fixtureAllowed ? 0 : 1}`;
  const [rows] = await getDatabase().$client.execute<JobRow[]>(
    `SELECT j.event_id,j.status,j.snapshot_digest,j.line_key,j.plan,j.proof FROM native_print_jobs j JOIN order_items i ON i.id=j.order_item_id AND i.order_id=j.order_id JOIN orders o ON o.id=i.order_id WHERE j.event_id=? AND j.status='rendering' AND ${mode}`,
    [eventId],
  );
  if (!rows[0]?.plan) return null;
  const plan = parse(rows[0].plan) as PrintPlan;
  if (
    (fixtureAllowed && plan.qualityWarnings?.length) ||
    plan.event?.eventId !== eventId ||
    plan.event.snapshotDigest !== rows[0].snapshot_digest
  )
    return null;
  // Candidate render rows are accepted only in the explicit isolated test
  // harness. The existing test checkout config above already binds loopback
  // mishop_test/secret; production and normal local DB remain closed.
  if (
    plan.renderProfile !== undefined &&
    (!fixtureAllowed ||
      plan.renderProfile !== "native-static-experimental-v1" ||
      process.env.MISHOP_NATIVE_STATIC_PARITY_TEST !== "1")
  )
    return null;
  return plan;
}
