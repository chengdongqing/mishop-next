/** Experimental renderer-only synthetic PNG proof. Does not place/pay an order
 * or enable candidate features in normal checkout. Requires isolated test DB. */
import assert from "node:assert/strict";
import mysql, { type RowDataPacket } from "mysql2/promise";
import sharp from "sharp";
import { materializePrintPlan } from "@pod/server/production/plan";
import { renderWithBrowser } from "@pod/server/production/browser-renderer";
import { syntheticStaticParityFixture } from "./fixtures/native-static-print";
const database = process.env.EMPTY_CHECKOUT_DATABASE_URL;
const origin = process.env.MISHOP_NATIVE_TEST_ORIGIN;
const secret = process.env.MISHOP_NATIVE_TEST_RENDER_SECRET;
if (
  process.env.MISHOP_NATIVE_TEST !== "1" ||
  process.env.MISHOP_NATIVE_STATIC_PARITY_TEST !== "1" ||
  process.env.MISHOP_NATIVE_CHECKOUT_TEST !== "1" ||
  !database ||
  !origin ||
  !/^http:\/\/127\.0\.0\.1:\d+$/.test(origin) ||
  !secret
)
  throw Error("Isolated static parity fixture required");
const url = new URL(database);
if (
  url.hostname !== "127.0.0.1" ||
  url.pathname !== "/mishop_test" ||
  !url.port ||
  url.port === "3306" ||
  database !== process.env.DATABASE_URL
)
  throw Error("Unsafe fixture DB");
const db = await mysql.createConnection(database);
const f = await syntheticStaticParityFixture();
const plan = materializePrintPlan(
  f.event,
  f.artifact,
  f.selection,
  f.validation,
  f.profile,
  f.assets,
  "d".repeat(64),
  { experimentalStaticParity: true },
);
try {
  const [rows] = await db.execute<RowDataPacket[]>("SELECT slug FROM products WHERE id=100");
  assert.equal(rows[0]?.slug, "native-fixture");
  // Render-only fixture row. No order/payment/fulfillment exists or changes.
  await db.execute(
    "INSERT INTO native_print_jobs(event_id,order_id,order_item_id,snapshot_digest,line_key,status,plan) VALUES(?,?,?,?,?,'rendering',?)",
    [
      plan.event.eventId,
      999001,
      999002,
      plan.event.snapshotDigest,
      plan.event.snapshotDigest,
      JSON.stringify(plan),
    ],
  );
  const outputs = await renderWithBrowser(
    { podOrigin: origin, renderSecret: secret },
    plan,
    process.env.CHROME_EXECUTABLE || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  );
  const bytes = outputs.get(plan.regions[0].printAreaId)!;
  assert.ok(bytes);
  const meta = await sharp(bytes).metadata();
  assert.equal(meta.format, "png");
  assert.equal(meta.width, 400);
  assert.equal(meta.height, 300);
  const rgba = await sharp(bytes).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const pixel = (x: number, y: number) => [
    ...rgba.data.subarray((y * 400 + x) * 4, (y * 400 + x) * 4 + 4),
  ];
  const red = (x: number, y: number) => {
    const [r, g, b, a] = pixel(x, y);
    return r > g + 50 && r > b + 50 && a > 200;
  };
  assert.ok(red(230, 85), "actual approved repositioned raster visible");
  assert.ok(red(320, 140), "actual direct shared raster visible");
  const ink = (l: number, t: number, r: number, b: number) => {
    let count = 0;
    for (let y = t; y < b; y++)
      for (let x = l; x < r; x++) {
        const [R, G, B, A] = pixel(x, y);
        if (Math.max(R, G, B) < 115 && A > 100) count++;
      }
    return count;
  };
  const curve = ink(15, 15, 180, 105),
    skew = ink(15, 100, 180, 145),
    paragraph = ink(15, 145, 230, 270);
  assert.ok(curve > 40 && skew > 40 && paragraph > 80, JSON.stringify({ curve, skew, paragraph }));
  const final = await sharp(bytes).png().withMetadata({ density: 300 }).toBuffer();
  assert.equal((await sharp(final).metadata()).density, 300);
  console.log(
    JSON.stringify({
      PASS: "experimental native static print",
      width: 400,
      height: 300,
      dpi: 300,
      curveInk: curve,
      skewInk: skew,
      paragraphInk: paragraph,
      sourceAndSharedPixels: true,
    }),
  );
} finally {
  await db
    .execute(
      "DELETE FROM native_print_jobs WHERE event_id=? AND order_id=999001 AND order_item_id=999002",
      [f.event.eventId],
    )
    .catch(() => {});
  await db.end();
}
