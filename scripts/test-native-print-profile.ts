/** Explicit physical profile for the already published isolated fixture only.
 * The operator supplies a NEW private temp path; never modify a real profile. */
import mysql, { type RowDataPacket } from "mysql2/promise";
import { writeFile, realpath } from "node:fs/promises";
import { dirname, basename, join } from "node:path";
const database = process.env.EMPTY_CHECKOUT_DATABASE_URL;
const file = process.env.MISHOP_NATIVE_CHECKOUT_PROFILE_FILE;
if (
  process.env.MISHOP_NATIVE_TEST !== "1" ||
  process.env.MISHOP_NATIVE_CHECKOUT_TEST !== "1" ||
  !database ||
  !file
)
  throw Error("Requires isolated native checkout fixture");
const url = new URL(database);
if (
  url.protocol !== "mysql:" ||
  url.hostname !== "127.0.0.1" ||
  url.pathname !== "/mishop_test" ||
  !url.port ||
  url.port === "3306"
)
  throw Error("Invalid isolated test DB");
const parent = await realpath(dirname(file));
if (
  !/^\/(?:private\/)?tmp\/mishop-native-[A-Za-z0-9._-]+$/.test(parent) ||
  !/^[A-Za-z0-9._-]+\.json$/.test(basename(file))
)
  throw Error("Invalid private fixture directory");
const db = await mysql.createConnection(database);
try {
  const [rows] = await db.execute<RowDataPacket[]>(
    "SELECT p.slug,c.published_preview FROM product_customization_configs c JOIN products p ON p.id=c.product_id WHERE p.id=100 AND c.revision=c.published_revision",
  );
  const raw = rows[0]?.published_preview;
  const snapshot = typeof raw === "string" ? JSON.parse(raw) : raw;
  if (
    rows.length !== 1 ||
    rows[0].slug !== "native-fixture" ||
    snapshot?.kind !== "mishop.native-preview" ||
    snapshot.product.id !== 100 ||
    !/^[a-f0-9]{64}$/.test(snapshot.digest) ||
    snapshot.designs.length !== 1 ||
    snapshot.designs[0].id !== 910003 ||
    snapshot.designs[0].width !== 400 ||
    snapshot.designs[0].height !== 300
  )
    throw Error("Wrong published rich fixture");
  const profile = {
    v: 1,
    productId: 100,
    designRevision: snapshot.digest,
    regions: [{ printAreaId: 910003, widthMm: (400 * 25.4) / 300, heightMm: 25.4, dpi: 300 }],
  };
  await writeFile(join(parent, basename(file)), JSON.stringify(profile), {
    flag: "wx",
    mode: 0o600,
  });
  console.log("Created isolated 400x300px at 300 DPI native proof profile.");
} finally {
  await db.end();
}
