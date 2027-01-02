import "server-only";
import type { Pool, RowDataPacket } from "mysql2/promise";
import { getDatabase } from "@/infrastructure/database";
import {
  nativeSourceDigest,
  projectNativePreview,
  freezeSimpleNativePreview,
} from "./native-preview-projection";
import { prepareRichNativePreview } from "./native-preview-rich";
import {
  loadPresentation,
  loadPresentationOptions,
  loadPresentationArtworks,
  storePresentation,
  publishPresentation,
} from "./product-presentation";
import {
  prepareNativeMockupPublication,
  type NativeMockupAsset,
} from "./native-mockup-publication";
import {
  validatePresentation,
  isEmptyPresentation,
  publicationIssues,
} from "./product-presentation-model";
import { readPublishedNativeRecord } from "./published-customization";
import { currentUserId } from "@/modules/auth/session";
import { customizationPermission } from "@pod/server/auth";
import { forbidden, redirect, notFound } from "next/navigation";
import {
  saveProductCustomizationSchema,
  draftArtworkDetailsSchema,
  type DesignOption,
  type ProductCustomizationDraft,
} from "./product-binding-model";

export const customizationDraftPath = "/admin/customization/customized-products";
import { BindingError } from "./product-binding-errors";
export { BindingError, isCustomizationSchemaMissing } from "./product-binding-errors";
async function reader() {
  const permission = await customizationPermission();
  if (permission === "anonymous")
    redirect("/auth/signin?callback=" + encodeURIComponent(customizationDraftPath));
  if (permission === "forbidden") forbidden();
  return permission;
}
type ProductRow = RowDataPacket & {
  id: number | string;
  name: string;
  enabled: 0 | 1;
  price?: string;
  picture_url?: string;
  revision: number | null;
  published_revision: number | null;
  designCount: number | string;
};
type DesignRow = RowDataPacket & {
  id: number;
  name: string | null;
  previewUrl?: string;
  width?: number;
  height?: number;
};
const mapDesign = (row: DesignRow): DesignOption => ({
  id: Number(row.id),
  name: row.name || "设计 #" + row.id,
  ...(row.previewUrl &&
  /^\/api\/customization\/(?:v1\/assets|media)\/[A-Za-z0-9_-]{1,128}$/.test(row.previewUrl)
    ? { previewUrl: row.previewUrl }
    : {}),
  ...(Number(row.width) > 0 && Number(row.height) > 0
    ? { width: Number(row.width), height: Number(row.height) }
    : {}),
});
export { listCustomizationProducts } from "./product-binding-read";

export async function readCustomizationDraft(
  productId: number,
): Promise<ProductCustomizationDraft> {
  const permission = await reader();
  const db = getDatabase().$client;
  const actor = await currentUserId();
  const [publisher] = await db.execute<RowDataPacket[]>(
    "SELECT can_publish FROM admin_readers WHERE user_id=?",
    [actor],
  );
  type DraftRow = ProductRow & { artwork_id: number | null; artwork_name: string | null };
  const [rows] = await db.execute<DraftRow[]>(
    "SELECT p.id,p.name,p.enabled,p.price,p.picture_url,c.revision,c.published_revision,d.artwork_id,JSON_UNQUOTE(JSON_EXTRACT(r.payload,'$.name')) AS artwork_name FROM products p LEFT JOIN product_customization_configs c ON c.product_id=p.id LEFT JOIN product_customization_designs d ON d.product_id=c.product_id LEFT JOIN customization_records r ON r.collection=d.collection AND r.id=d.artwork_id WHERE p.id=? ORDER BY d.position",
    [productId],
  );
  const product = rows[0];
  if (!product) notFound();
  const designs = rows.flatMap((row) =>
    row.artwork_id === null
      ? []
      : [{ id: Number(row.artwork_id), name: row.artwork_name || "设计 #" + row.artwork_id }],
  );

  const presentation = await loadPresentation(db, productId);
  const details = presentation.available
    ? await loadPresentationOptions(
        db,
        productId,
        designs.map((d) => d.id),
      )
    : { artworks: [], skus: [] };
  const published =
    product.published_revision === null ? null : await readPublishedNativeRecord(productId, true);
  return {
    product: {
      id: Number(product.id),
      name: product.name,
      enabled: !!product.enabled,
      price: product.price == null ? undefined : String(product.price),
      imageUrl: product.picture_url || undefined,
    },
    revision: product.revision ?? 0,
    designs,
    presentationAvailable: presentation.available,
    presentation: presentation.draft,
    artworkDetails: details.artworks,
    skus: details.skus,
    editable: permission === "editor",
    publishable: permission === "editor" && Boolean(publisher[0]?.can_publish),
    previewState:
      product.published_revision == null
        ? "draft"
        : published?.current && published.draftCurrent
          ? "published"
          : "stale",
  };
}
export async function listDesignOptions(query: string): Promise<DesignOption[]> {
  await reader();
  const q = query.trim().slice(0, 100);
  const [designs] = await getDatabase().$client.execute<DesignRow[]>(
    "SELECT id,JSON_UNQUOTE(JSON_EXTRACT(payload,'$.name')) AS name,JSON_UNQUOTE(JSON_EXTRACT(payload,'$.preview_image')) AS previewUrl,JSON_EXTRACT(payload,'$.width') AS width,COALESCE(JSON_EXTRACT(payload,'$.high'),JSON_EXTRACT(payload,'$.height')) AS height FROM customization_records WHERE collection='custom_template' AND (JSON_UNQUOTE(JSON_EXTRACT(payload,'$.name')) LIKE ? OR CAST(id AS CHAR)=?) ORDER BY id DESC LIMIT 100",
    ["%" + q + "%", q],
  );
  return designs.map(mapDesign);
}

/** Read an operator's unsaved selected designs without mutating product links. */
export async function readDraftArtworkDetails(raw: unknown) {
  const selection = draftArtworkDetailsSchema.safeParse(raw);
  if (!selection.success) throw new BindingError("定制设计选择无效");
  if ((await reader()) !== "editor") throw new BindingError("当前账号没有编辑商品定制的权限");
  const { productId, artworkIds } = selection.data;
  const db = getDatabase().$client;
  const [products] = await db.execute<RowDataPacket[]>("SELECT id FROM products WHERE id=?", [
    productId,
  ]);
  if (!products.length) throw new BindingError("商品不存在");
  const artworks = await loadPresentationArtworks(db, artworkIds);
  if (artworks.length !== artworkIds.length) throw new BindingError("所选设计不存在或已删除");
  return artworks;
}

// Shared transaction boundary: lock customization_meta before records, matching
// native design writes; lock host product and recheck active actor permission.
export async function writeCustomizationDraft(pool: Pool, actor: number, raw: unknown) {
  const selection = saveProductCustomizationSchema.safeParse(raw);
  if (!selection.success) throw new BindingError("定制商品配置无效（最多 50 个不重复设计）");
  const { productId, revision, artworkIds } = selection.data;
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const [meta] = await connection.execute<RowDataPacket[]>(
      "SELECT next_id FROM customization_meta WHERE id=1 FOR UPDATE",
    );
    if (meta.length !== 1) throw new BindingError("定制资源库尚未初始化");
    const [actors] = await connection.execute<RowDataPacket[]>(
      "SELECT a.user_id FROM admin_readers a INNER JOIN users u ON u.id=a.user_id WHERE a.user_id=? AND u.enabled=1 AND a.can_read_catalog=1 AND a.can_edit_catalog=1 FOR SHARE",
      [actor],
    );
    if (actors.length !== 1) throw new BindingError("当前账号没有编辑商品定制的权限");
    const [products] = await connection.execute<RowDataPacket[]>(
      "SELECT id,picture_url FROM products WHERE id=? FOR UPDATE",
      [productId],
    );
    if (products.length !== 1) throw new BindingError("商品不存在");
    const [configs] = await connection.execute<(RowDataPacket & { revision: number })[]>(
      "SELECT revision FROM product_customization_configs WHERE product_id=? FOR UPDATE",
      [productId],
    );
    if ((configs[0]?.revision ?? 0) !== revision)
      throw new BindingError("此配置已有更新，请刷新后重试");
    if (artworkIds.length) {
      const placeholders = artworkIds.map(() => "?").join(",");
      const [records] = await connection.execute<RowDataPacket[]>(
        "SELECT id FROM customization_records WHERE collection='custom_template' AND id IN (" +
          placeholders +
          ") FOR SHARE",
        artworkIds,
      );
      if (records.length !== artworkIds.length) throw new BindingError("所选设计不存在或已删除");
    }
    const storedPresentation = await loadPresentation(connection, productId, true);
    let rawPresentation = selection.data.presentation ?? storedPresentation.draft;
    if (!storedPresentation.available && !isEmptyPresentation(rawPresentation))
      throw new BindingError("定制规格与打印区域配置尚未初始化");
    if (storedPresentation.available) {
      try {
        const scope = await loadPresentationOptions(connection, productId, artworkIds, true);
        rawPresentation = validatePresentation(
          rawPresentation,
          scope.artworks,
          scope.skus,
          typeof products[0]?.picture_url === "string" ? products[0].picture_url : undefined,
        );
        await prepareNativeMockupPublication(connection, rawPresentation.mockups);
      } catch {
        throw new BindingError("规格、设计模板或打印尺寸配置无效，请检查商品与设计关联");
      }
    }
    const next = revision + 1;
    if (configs.length)
      await connection.execute(
        "UPDATE product_customization_configs SET revision=?,updated_by=? WHERE product_id=?",
        [next, actor, productId],
      );
    else
      await connection.execute(
        "INSERT INTO product_customization_configs(product_id,revision,updated_by) VALUES(?,?,?)",
        [productId, next, actor],
      );
    await connection.execute("DELETE FROM product_customization_designs WHERE product_id=?", [
      productId,
    ]);
    for (const [position, id] of artworkIds.entries())
      await connection.execute(
        "INSERT INTO product_customization_designs(product_id,artwork_id,position) VALUES(?,?,?)",
        [productId, id, position],
      );
    if (storedPresentation.available)
      await storePresentation(connection, productId, rawPresentation);
    await connection.commit();
    return next;
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}
export async function saveCustomizationDraft(raw: unknown) {
  const actor = await currentUserId();
  if (!actor) throw new BindingError("请重新登录");
  return writeCustomizationDraft(getDatabase().$client, actor, raw);
}

/** Publish/withdraw this product's preview only. No catalog or design row mutation.
 * Publication CAS increments the revision and validates all current design records. */
export async function writeNativePreviewPublication(
  pool: Pool,
  actor: number,
  productId: number,
  revision: number,
  publish: boolean,
) {
  if (
    !Number.isSafeInteger(productId) ||
    productId <= 0 ||
    !Number.isSafeInteger(revision) ||
    revision <= 0 ||
    revision >= 4_294_967_295 ||
    typeof publish !== "boolean"
  )
    throw new BindingError("配置版本无效");
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [meta] = await conn.execute<RowDataPacket[]>(
      "SELECT next_id FROM customization_meta WHERE id=1 FOR UPDATE",
    );
    if (meta.length !== 1) throw new BindingError("定制资源库尚未初始化");
    const [actors] = await conn.execute<RowDataPacket[]>(
      "SELECT a.user_id FROM admin_readers a INNER JOIN users u ON u.id=a.user_id WHERE a.user_id=? AND u.enabled=1 AND a.can_read_catalog=1 AND a.can_edit_catalog=1 AND a.can_publish=1 FOR SHARE",
      [actor],
    );
    if (actors.length !== 1) throw new BindingError("当前账号没有发布商品定制预览的权限");
    const [products] = await conn.execute<
      (RowDataPacket & {
        id: number | string;
        name: string;
        enabled: 0 | 1;
        picture_url?: string;
      })[]
    >("SELECT id,name,enabled,picture_url FROM products WHERE id=? FOR UPDATE", [productId]);
    if (!products.length) throw new BindingError("商城商品不存在");
    const [configs] = await conn.execute<(RowDataPacket & { revision: number })[]>(
      "SELECT revision FROM product_customization_configs WHERE product_id=? FOR UPDATE",
      [productId],
    );
    if (configs[0]?.revision !== revision) throw new BindingError("配置已有更新，请刷新");
    const presentation = await loadPresentation(conn, productId, true);
    let mockupAssets: NativeMockupAsset[] = [];
    let publishedSkuScope: import("./product-presentation").PublishedSkuRevision[] = [];
    const next = revision + 1;
    if (publish) {
      if (!products[0].enabled) throw new BindingError("商城商品尚未上架，不能发布顾客预览");
      const [rows] = await conn.execute<
        (RowDataPacket & { artwork_id: number; payload: unknown })[]
      >(
        "SELECT d.artwork_id,r.payload FROM product_customization_designs d INNER JOIN customization_records r ON d.collection=r.collection AND d.artwork_id=r.id WHERE d.product_id=? ORDER BY d.position FOR SHARE",
        [productId],
      );
      const designs = rows.map((row) => ({
        id: Number(row.artwork_id),
        payload:
          typeof row.payload === "string" ? (JSON.parse(row.payload) as unknown) : row.payload,
      }));
      if (!presentation.available) throw new BindingError("规格和打印区域数据表尚未初始化");
      if (presentation.available) {
        try {
          const scope = await loadPresentationOptions(
            conn,
            productId,
            designs.map((d) => d.id),
            true,
          );
          publishedSkuScope = scope.skus.map((s) => {
            if (!Number.isSafeInteger(s.attributeRevision) || Number(s.attributeRevision) <= 0)
              throw Error("Invalid SKU revision");
            return { skuId: s.id, attributeRevision: s.attributeRevision! };
          });
          presentation.draft = validatePresentation(
            presentation.draft,
            scope.artworks,
            scope.skus,
            products[0]?.picture_url,
          );
          const [issue] = publicationIssues(
            presentation.draft,
            designs.map((d) => d.id),
            scope.skus,
          );
          if (issue) throw new BindingError(issue);
          mockupAssets = (await prepareNativeMockupPublication(conn, presentation.draft.mockups))
            .assets;
        } catch (error) {
          if (error instanceof BindingError) throw error;
          throw new BindingError("规格、设计模板或打印尺寸已变化，请更新配置");
        }
      }
      const product = { id: productId, name: products[0].name };
      const rich = await prepareRichNativePreview({ connection: conn, product, designs });
      // Native full renderer takes priority. A limited simple fallback is safe
      // only if the entire visible design is supported and no image is omitted.
      let snapshot: string | null = null;
      if (rich.ok) {
        if (!rich.snapshot.validationAvailable)
          throw new BindingError("当前设计尚不支持购买验证，请调整设计");
        snapshot = JSON.stringify(rich.snapshot);
        if (Buffer.byteLength(snapshot, "utf8") > 8 * 1024 * 1024)
          throw new BindingError("公开预览快照过大");
      } else {
        if (
          presentation.draft.skuRules.length ||
          presentation.draft.mockups.length ||
          presentation.draft.display.formMode !== "inline"
        ) {
          console.warn("定制商品完整原生预览发布被拒绝", {
            productId,
            artworkIds: designs.map((design) => design.id),
            reason: rich.message,
          });
          throw new BindingError("无法发布完整原生预览：" + rich.message);
        }
        const simple = projectNativePreview(product, designs);
        if (
          !simple.ok ||
          simple.projection.designs.some((d) => d.layers.some((l) => l.kind === "image"))
        )
          throw new BindingError("原生预览暂不可发布：" + rich.message);
        snapshot = JSON.stringify(freezeSimpleNativePreview(product, simple.projection));
      }
      await conn.execute(
        "UPDATE product_customization_configs SET revision=?,published_revision=?,published_digest=?,published_preview=?,updated_by=? WHERE product_id=?",
        [next, next, nativeSourceDigest(product, designs), snapshot, actor, productId],
      );
    } else {
      await conn.execute(
        "UPDATE product_customization_configs SET revision=?,published_revision=NULL,published_digest=NULL,published_preview=NULL,updated_by=? WHERE product_id=?",
        [next, actor, productId],
      );
    }
    if (presentation.available)
      await publishPresentation(
        conn,
        productId,
        publish,
        next,
        mockupAssets,
        publish ? { presentation: presentation.draft, skuScope: publishedSkuScope } : undefined,
      );
    await conn.commit();
    return next;
  } catch (error) {
    await conn.rollback();
    throw error;
  } finally {
    conn.release();
  }
}
export async function setNativePreviewPublication(
  productId: number,
  revision: number,
  publish: boolean,
) {
  const actor = await currentUserId();
  if (!actor) throw new BindingError("请重新登录");
  return writeNativePreviewPublication(getDatabase().$client, actor, productId, revision, publish);
}
