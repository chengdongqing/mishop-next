import "server-only";
import { createHash } from "node:crypto";
import type { RowDataPacket } from "mysql2/promise";
import { getDatabase } from "@/infrastructure/database";
import { localPrintReceipt, verifiedPrintReceipt, localTestPrintRead } from "./order-print-policy";
import { isMissingMysqlTable } from "@/infrastructure/mysql-errors";

type PrintRow = RowDataPacket & {
  order_item_id: number;
  test_only: number;
  quality_review: number;
  quality_source: number;
  quality_aspect: number;
  status: "accepted" | "rendering" | "outputs_reported" | "failed";
  failure_code: string | null;
  print_area_id: number | null;
  width_px: number | null;
  height_px: number | null;
  dpi: number | null;
};

const orderPrintTables = `
  FROM native_print_jobs j JOIN order_items i ON i.id=j.order_item_id AND i.order_id=j.order_id
  JOIN orders o ON o.id=i.order_id
  JOIN admin_readers a ON a.user_id=? AND a.can_read_orders=1 AND a.can_fulfill_orders=1
`;
const localMarker = "IFNULL(JSON_CONTAINS_PATH(i.customization,'one','$.production.localTest'),0)";
const qualityReview = "IFNULL(JSON_LENGTH(JSON_EXTRACT(j.proof,'$.qualityWarnings'))>0,0)";
const qualitySource =
  "IFNULL(JSON_CONTAINS(j.proof,JSON_QUOTE('source_resolution'),'$.qualityWarnings'),0)";
const qualityAspect =
  "IFNULL(JSON_CONTAINS(j.proof,JSON_QUOTE('image_aspect'),'$.qualityWarnings'),0)";
const authorizedOrderPrint = `
  WHERE j.order_id=? AND i.line_key=j.line_key AND j.snapshot_digest=j.line_key
  AND (
    (${localMarker}=0
     AND JSON_UNQUOTE(JSON_EXTRACT(i.customization,'$.production.fulfillment'))='manual'
     AND IFNULL(JSON_UNQUOTE(JSON_EXTRACT(j.proof,'$.testOnly'))='true',0)=0
     AND EXISTS (SELECT 1 FROM payment_attempts p WHERE p.state IN ('paid','refunded')
       AND ${verifiedPrintReceipt}))
    OR
    (?=1 AND ${localMarker}=1
     AND (JSON_UNQUOTE(JSON_EXTRACT(i.customization,'$.production.localTest.printStatus'))='verified' OR (JSON_UNQUOTE(JSON_EXTRACT(i.customization,'$.production.localTest.printStatus'))='blocked' AND JSON_UNQUOTE(JSON_EXTRACT(i.customization,'$.production.localTest.reason')) IN ('source_resolution','text_effects','text_blank')))
     AND (j.status<>'outputs_reported' OR JSON_UNQUOTE(JSON_EXTRACT(j.proof,'$.testOnly'))='true')
     AND EXISTS (SELECT 1 FROM payment_attempts p WHERE ${localPrintReceipt}))
  )
`;

export async function listOrderPrintFiles(
  actorId: number,
  orderId: number,
  request?: Pick<Headers, "get">,
) {
  try {
    const [rows] = await getDatabase().$client.execute<PrintRow[]>(
      `SELECT j.order_item_id,j.status,j.failure_code,f.print_area_id,f.width_px,f.height_px,f.dpi,${localMarker} AS test_only,${qualityReview} AS quality_review,${qualitySource} AS quality_source,${qualityAspect} AS quality_aspect
      ${orderPrintTables}
      LEFT JOIN native_print_outputs f ON f.event_id=j.event_id AND j.status='outputs_reported'
      ${authorizedOrderPrint}
      ORDER BY j.order_item_id,f.print_area_id`,
      [actorId, orderId, Number(localTestPrintRead(request))],
    );
    return rows;
  } catch (error) {
    if (isMissingMysqlTable(error)) return [];
    throw error;
  }
}

export async function readOrderPrintFile(
  actorId: number,
  orderId: number,
  itemId: number,
  areaId: number,
  request?: Pick<Headers, "get">,
) {
  const [rows] = await getDatabase().$client.execute<RowDataPacket[]>(
    `SELECT f.bytes,f.sha256,${localMarker} AS test_only,${qualityReview} AS quality_review ${orderPrintTables}
    JOIN native_print_outputs f ON f.event_id=j.event_id AND f.mime='image/png'
    ${authorizedOrderPrint}
    AND j.status='outputs_reported' AND j.order_item_id=? AND f.print_area_id=? LIMIT 1`,
    [actorId, orderId, Number(localTestPrintRead(request)), itemId, areaId],
  );
  const row = rows[0];
  return Buffer.isBuffer(row?.bytes) &&
    createHash("sha256").update(row.bytes).digest("hex") === row.sha256
    ? {
        bytes: row.bytes as Buffer,
        testOnly: Number(row.test_only) === 1,
        qualityReview: Number(row.quality_review) === 1,
      }
    : null;
}
