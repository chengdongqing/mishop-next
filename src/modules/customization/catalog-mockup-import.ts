import "server-only";
import { lookup } from "node:dns/promises";
import { request } from "node:https";
import { isIPv4 } from "node:net";
import sharp from "sharp";
import { getDatabase } from "@/infrastructure/database";
import { customizationPermission } from "@pod/server/auth";
import { uploadMedia } from "@pod/server/api/media-operations";
import type { RowDataPacket } from "mysql2/promise";
import { catalogMockupImages } from "./catalog-mockup-images";
import { allowedCatalogCdn, catalogMockupByteLimit as limit } from "./catalog-mockup-origin";
export { allowedCatalogCdn } from "./catalog-mockup-origin";
export class CatalogMockupNetworkError extends Error {}

export function publicIpv4(address: string) {
  if (!isIPv4(address)) return false;
  const [a, b, c] = address.split(".").map(Number);
  return !(
    a === 0 ||
    a === 10 ||
    a === 127 ||
    a >= 224 ||
    (a === 100 && b >= 64 && b <= 127) ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && (b === 168 || (b === 0 && (c === 0 || c === 2)) || (b === 88 && c === 99))) ||
    (a === 198 && (b === 18 || b === 19 || (b === 51 && c === 100))) ||
    (a === 203 && b === 0 && c === 113)
  );
}
/** Pin DNS result to the TLS connection; no redirects, no private/link-local
 * endpoints, no arbitrary origins, no credentials. A hard byte cap applies
 * while streaming, not just to Content-Length. */
async function fetchCatalogRaster(url: URL) {
  const answers = await lookup(url.hostname, { family: 4, all: true });
  if (!answers.length || answers.some((a) => !publicIpv4(a.address)))
    throw Error("Unsafe catalog image host");
  const address = answers[0].address;
  return new Promise<Buffer>((resolve, reject) => {
    const req = request(
      url,
      {
        agent: false,
        family: 4,
        signal: AbortSignal.timeout(12000),
        servername: url.hostname,
        headers: { Accept: "image/png,image/jpeg,image/webp" },
        lookup: (_hostname, options, cb) => {
          if (options.all) cb(null, [{ address, family: 4 }]);
          else cb(null, address, 4);
        },
      },
      (res) => {
        const type = String(res.headers["content-type"] ?? "").split(";")[0];
        if (
          res.statusCode !== 200 ||
          !["image/png", "image/jpeg", "image/webp", "application/octet-stream"].includes(type) ||
          Number(res.headers["content-length"] ?? 0) > limit
        ) {
          res.destroy();
          reject(Error("Catalog image unavailable"));
          return;
        }
        const chunks: Buffer[] = [];
        let size = 0;
        res.on("data", (chunk: Buffer) => {
          size += chunk.length;
          if (size > limit) {
            res.destroy(Error("Image exceeds limit"));
            return;
          }
          chunks.push(chunk);
        });
        res.on("end", () => resolve(Buffer.concat(chunks, size)));
        res.on("error", reject);
        res.on("aborted", () => reject(Error("Image interrupted")));
      },
    );
    req.on("error", reject);
    req.end();
  });
}
/** Exact catalog membership and editor permission are checked before network or
 * storage. The normal immutable admin media upload is reused for publication. */
export async function importCatalogMockup(productId: number, source: string) {
  if (
    !Number.isSafeInteger(productId) ||
    productId < 1 ||
    typeof source !== "string" ||
    source.length > 2048 ||
    (await customizationPermission()) !== "editor"
  )
    throw Error("Not authorized");
  const url = allowedCatalogCdn(source);
  if (!url) throw Error("Unsupported catalog image origin");
  const db = getDatabase().$client;
  const [[product], [skus]] = await Promise.all([
    db.execute<RowDataPacket[]>("SELECT picture_url FROM products WHERE id=?", [productId]),
    db.execute<RowDataPacket[]>(
      "SELECT id,name,picture_url,gallery FROM product_skus WHERE product_id=? AND deleted_at IS NULL",
      [productId],
    ),
  ]);
  if (!product[0]) throw Error("Product unavailable");
  const candidates = catalogMockupImages(
    product[0].picture_url,
    skus.map((s) => ({
      id: Number(s.id),
      name: String(s.name),
      imageUrl: s.picture_url,
      galleryUrls: (() => {
        try {
          const value = typeof s.gallery === "string" ? JSON.parse(s.gallery) : s.gallery;
          return Array.isArray(value) ? value.filter((x) => typeof x === "string") : [];
        } catch {
          return [];
        }
      })(),
    })),
  );
  if (!candidates.some((c) => c.url === source)) throw Error("Image not linked to catalog product");
  let bytes: Buffer;
  try {
    bytes = await fetchCatalogRaster(url);
  } catch {
    // Only after editor authorization and exact product image membership.
    // The browser can read a CORS-enabled image without exposing the server
    // to a fake/private DNS address (e.g. a local proxy resolver).
    throw new CatalogMockupNetworkError("Catalog image network unavailable");
  }
  const meta = await sharp(bytes, {
    limitInputPixels: 40_000_000,
    animated: false,
    failOn: "error",
  }).metadata();
  const mime =
    meta.format === "png"
      ? "image/png"
      : meta.format === "jpeg"
        ? "image/jpeg"
        : meta.format === "webp"
          ? "image/webp"
          : null;
  if (
    !mime ||
    !meta.width ||
    !meta.height ||
    meta.width > 12000 ||
    meta.height > 12000 ||
    meta.width * meta.height > 40_000_000
  )
    throw Error("Invalid raster dimensions or format");
  const file = new File([Uint8Array.from(bytes)], "catalog-" + productId + "." + meta.format, {
    type: mime,
  });
  const form = new FormData();
  form.append("file", file);
  if ((await customizationPermission()) !== "editor") throw Error("Not authorized");
  const asset = await uploadMedia(form, true, false);
  return { imageUrl: asset.url, width: meta.width, height: meta.height };
}
