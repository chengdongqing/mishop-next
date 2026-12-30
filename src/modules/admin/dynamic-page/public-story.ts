import "server-only";
import { createHash } from "node:crypto";
import { and, eq, exists, or, sql } from "drizzle-orm";
import { getDatabase } from "@/infrastructure/database";
import { dynamicProductPages, dynamicProductPageBindings, products } from "@/lib/schema";
import { sanitizePublicSnapshot } from "./public-snapshot";
import { verifyDynamicArtifact } from "./publication";
import { validDynamicPageId as isDynamicPageId } from "@/modules/products/presentation";

export type PublicDynamicStory = { html: string; css: string; version: string; moduleUrl?: string };
const hash = (js: string) => createHash("sha256").update(js).digest("hex");
const assetUrl = (id: number, js: string) => "/api/public/dynamic-story/" + id + "/" + hash(js);

export async function readPublicDynamicStory(id: number): Promise<PublicDynamicStory | null> {
  if (!isDynamicPageId(id)) return null;
  const [row] = await getDatabase()
    .select({ payload: dynamicProductPages.publishedData })
    .from(dynamicProductPages)
    .where(eq(dynamicProductPages.id, id));
  const payload = row?.payload,
    artifact = payload?.artifact;
  if (!payload || !artifact) return null;
  return {
    html: sanitizePublicSnapshot(artifact.html),
    css: artifact.css,
    version: hash(artifact.js + "\0" + artifact.css + "\0" + artifact.html),
    ...(payload.format !== "html" && artifact.js ? { moduleUrl: assetUrl(id, artifact.js) } : {}),
  };
}

/** The public executable is a verified trusted-admin artifact, not
 * arbitrary request data. Recheck compilation on the initial content-hash
 * request and expose only artifacts referenced by visible products. */
export async function readPublicStoryModule(id: number, digest: string) {
  if (!isDynamicPageId(id) || !/^[a-f0-9]{64}$/.test(digest)) return null;
  const db = getDatabase();
  const related = db
    .select({ id: products.id })
    .from(products)
    .where(
      and(
        eq(products.enabled, true),
        eq(products.detailMode, "dynamic"),
        or(
          eq(products.detailTemplate, "dynamic:" + id),
          exists(
            db
              .select({ one: sql`1` })
              .from(dynamicProductPageBindings)
              .where(
                and(
                  eq(dynamicProductPageBindings.pageId, id),
                  eq(dynamicProductPageBindings.productId, products.id),
                  sql`${dynamicProductPageBindings.slot} <> '__draft'`,
                ),
              ),
          ),
        ),
      ),
    );
  const [row] = await db
    .select({ payload: dynamicProductPages.publishedData })
    .from(dynamicProductPages)
    .where(and(eq(dynamicProductPages.id, id), exists(related)));
  const payload = row?.payload,
    artifact = payload?.artifact;
  if (!payload || payload.format === "html" || !artifact?.js || hash(artifact.js) !== digest)
    return null;
  if (!(await verifyDynamicArtifact(payload))) return null;
  // No eval/Function and no server-side execution. Browser imports this
  // same-origin ES module and supplies the storefront's own React instance.
  return (
    "export default function createStory(React) {\nconst exports = Object.create(null);\n" +
    artifact.js +
    "\nreturn exports.default;\n}\n"
  );
}
