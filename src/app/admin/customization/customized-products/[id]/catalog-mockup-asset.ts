"use client";
import { uploadMockupAsset } from "./mockup-upload";
import { importCustomizationCatalogMockup } from "@/services/customization-bindings";
import {
  allowedCatalogCdn,
  catalogMockupByteLimit,
} from "@/modules/customization/catalog-mockup-origin";
/** Local public product assets can be SVG, e.g. the demo. Render actual source
 * into a clean raster, then pass it through ordinary admin upload validation. */
async function localRaster(source: string) {
  if (
    !source.startsWith("/") ||
    source.startsWith("//") ||
    source.includes("..") ||
    source.startsWith("/api/") ||
    !/\.(png|jpe?g|webp|svg)(?:\?.*)?$/i.test(source)
  )
    throw Error("Unsupported local image");
  const image = new Image();
  await new Promise<void>((resolve, reject) => {
    image.onload = () => resolve();
    image.onerror = () => reject(Error("Image unavailable"));
    image.src = source;
  });
  const width = image.naturalWidth,
    height = image.naturalHeight;
  if (width < 1 || height < 1 || width > 12000 || height > 12000 || width * height > 40_000_000)
    throw Error("Invalid dimensions");
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw Error("Canvas unavailable");
  try {
    ctx.drawImage(image, 0, 0);
    const blob = await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob((v) => (v ? resolve(v) : reject(Error("Image rendering failed"))), "image/png"),
    );
    return await uploadMockupAsset(new File([blob], "catalog-image.png", { type: "image/png" }));
  } finally {
    canvas.width = 0;
    canvas.height = 0;
  }
}
export class CatalogMockupAdoptionError extends Error {
  constructor(public readonly reason: "network" | "source") {
    super(reason);
  }
}

/** Server has already checked the operator and exact catalog URL membership.
 * Use a bounded CORS read in the user's browser only when pinned public DNS
 * prevents a server import. No cookies, no redirects, no server SSRF fallback. */
async function browserCatalogRaster(source: string) {
  const url = allowedCatalogCdn(source);
  if (!url) throw new CatalogMockupAdoptionError("source");
  const response = await fetch(url.href, {
    mode: "cors",
    credentials: "omit",
    redirect: "error",
    signal: AbortSignal.timeout(15000),
  });
  const type = (response.headers.get("content-type") ?? "").split(";")[0];
  if (
    !response.ok ||
    !["image/png", "image/jpeg", "image/webp"].includes(type) ||
    Number(response.headers.get("content-length") ?? 0) > catalogMockupByteLimit ||
    !response.body
  )
    throw new CatalogMockupAdoptionError("network");
  const reader = response.body.getReader();
  const chunks: BlobPart[] = [];
  let length = 0;
  try {
    for (;;) {
      const result = await reader.read();
      if (result.done) break;
      length += result.value.byteLength;
      if (length > catalogMockupByteLimit) throw new CatalogMockupAdoptionError("network");
      chunks.push(Uint8Array.from(result.value));
    }
  } finally {
    await reader.cancel().catch(() => {});
    reader.releaseLock();
  }
  return uploadMockupAsset(
    new File(chunks, "catalog-image." + (type === "image/jpeg" ? "jpg" : type.split("/")[1]), {
      type,
    }),
  );
}

export async function adoptCatalogMockup(productId: number, source: string) {
  if (source.startsWith("/")) return localRaster(source);
  const result = await importCustomizationCatalogMockup(productId, source);
  if (result.ok) return result.image;
  if (!result.browserFallback) throw new CatalogMockupAdoptionError("source");
  try {
    return await browserCatalogRaster(source);
  } catch {
    throw new CatalogMockupAdoptionError("network");
  }
}
