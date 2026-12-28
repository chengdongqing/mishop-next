import { rankProductIds } from "@/modules/products/admin-search";
import "server-only";
import type { RowDataPacket } from "mysql2/promise";
import { getDatabase } from "@/infrastructure/database";
import { customizationPermission } from "@pod/server/auth";
import { currentUserId } from "@/modules/auth/session";
import { forbidden, redirect } from "next/navigation";
async function reader() {
  const permission = await customizationPermission();
  if (permission === "anonymous")
    redirect(
      "/auth/signin?callback=" + encodeURIComponent("/admin/customization/customized-products"),
    );
  if (permission === "forbidden") forbidden();
  return permission;
}
type ProductRow = RowDataPacket & {
  id: number | string;
  name: string;
  configuration_name?: string | null;
  enabled: 0 | 1;
  revision: number | null;
  published_revision: number | null;
  designCount: number | string;
  picture_url?: string;
  updated_at?: Date | string;
};
const limit = 25;
export type CustomizationListStatus = "all" | "published" | "unpublished" | "updateRequired";
export function customizationListStatus(value: unknown): CustomizationListStatus {
  return value === "published" || value === "unpublished" || value === "updateRequired"
    ? value
    : "all";
}

export async function listCustomizationProducts(
  page: number,
  query: string,
  mode: "configured" | "available" = "configured",
  status: CustomizationListStatus = "all",
) {
  const permission = await reader();
  if (mode === "available" && permission !== "editor") forbidden();
  const q = query.trim().slice(0, 100);
  const pageSize = mode === "available" ? 12 : limit;
  const state = customizationListStatus(status);
  const publicationFilter =
    mode !== "configured"
      ? ""
      : state === "published"
        ? " AND c.published_revision IS NOT NULL"
        : state === "unpublished"
          ? " AND c.published_revision IS NULL"
          : state === "updateRequired"
            ? " AND c.published_revision IS NOT NULL AND c.published_revision<>c.revision"
            : "";
  const selector =
    mode === "available" ? "c.product_id IS NULL" : "c.product_id IS NOT NULL" + publicationFilter;
  const db = getDatabase();
  const database = db.$client;
  const ranked = await rankProductIds(db, q);
  const order = mode === "configured" ? "c.updated_at DESC,c.product_id DESC" : "p.id DESC";
  const readPage = (includeConfigurationName: boolean) => {
    const join = includeConfigurationName
      ? " LEFT JOIN product_customization_presentation pr ON pr.product_id=p.id"
      : "";
    const name = includeConfigurationName
      ? ",JSON_UNQUOTE(JSON_EXTRACT(pr.draft,'$.configurationName')) AS configuration_name"
      : "";
    const productMatch =
      "p.id IN (SELECT product_id FROM JSON_TABLE(?, '$[*]' COLUMNS (product_id INT PATH '$')) ranked_products)";
    const search = !q
      ? "1=1"
      : includeConfigurationName
        ? "(" +
          productMatch +
          " OR LOCATE(?,JSON_UNQUOTE(JSON_EXTRACT(pr.draft,'$.configurationName')))>0)"
        : productMatch;
    const matches = !q
      ? []
      : includeConfigurationName
        ? [JSON.stringify(ranked), q]
        : [JSON.stringify(ranked)];
    return Promise.all([
      database.execute<(RowDataPacket & { total: number | string })[]>(
        `SELECT COUNT(*) AS total FROM products p LEFT JOIN product_customization_configs c ON c.product_id=p.id${join} WHERE ${selector} AND ${search}`,
        matches,
      ),
      database.execute<ProductRow[]>(
        `SELECT p.id,p.name,p.enabled,p.picture_url,c.updated_at,c.revision,c.published_revision${name},(SELECT COUNT(*) FROM product_customization_designs d WHERE d.product_id=p.id) AS designCount FROM products p LEFT JOIN product_customization_configs c ON c.product_id=p.id${join} WHERE ${selector} AND ${search} ORDER BY ${order} LIMIT ? OFFSET ?`,
        [...matches, pageSize, (page - 1) * pageSize],
      ),
    ]);
  };
  const [[count], [rows]] = await readPage(mode === "configured").catch((error) => {
    if (
      mode !== "configured" ||
      !(error instanceof Error && "code" in error && error.code === "ER_NO_SUCH_TABLE")
    )
      throw error;
    return readPage(false);
  });
  let publishable = false;
  if (mode === "configured" && permission === "editor") {
    const actor = await currentUserId();
    const [publishers] = await database.execute<RowDataPacket[]>(
      "SELECT can_publish FROM admin_readers WHERE user_id=?",
      [actor],
    );
    publishable = !!publishers[0]?.can_publish;
  }
  const images = new Map<number, string[]>();
  if (mode === "configured" && rows.length) {
    try {
      const [presentations] = await database.execute<RowDataPacket[]>(
        "SELECT product_id, JSON_EXTRACT(draft,'$.mockups') AS mockups FROM product_customization_presentation WHERE product_id IN (" +
          rows.map(() => "?").join(",") +
          ")",
        rows.map((r) => Number(r.id)),
      );
      for (const row of presentations) {
        const raw: unknown =
          typeof row.mockups === "string" ? JSON.parse(row.mockups) : row.mockups;
        if (Array.isArray(raw))
          images.set(
            Number(row.product_id),
            raw.flatMap((m: unknown) => {
              if (
                !m ||
                typeof m !== "object" ||
                !("imageUrl" in m) ||
                typeof m.imageUrl !== "string"
              )
                return [];
              return /^\/api\/customization\/(?:v1\/assets|media)\/[A-Za-z0-9_-]{1,128}$/.test(
                m.imageUrl,
              )
                ? [m.imageUrl]
                : [];
            }),
          );
      }
    } catch (error) {
      if (!(error instanceof Error && "code" in error && error.code === "ER_NO_SUCH_TABLE"))
        throw error;
    }
  }
  return {
    publishable,
    editable: permission === "editor",
    total: Number(count[0]?.total ?? 0),
    pageSize,
    products: rows.map((row) => ({
      id: Number(row.id),
      name:
        typeof row.configuration_name === "string" && row.configuration_name.trim()
          ? row.configuration_name
          : row.name,
      productName: row.name,
      enabled: !!row.enabled,
      revision: row.revision ?? 0,
      designCount: Number(row.designCount),
      images: images.get(Number(row.id))?.length
        ? images.get(Number(row.id))!
        : row.picture_url
          ? [row.picture_url]
          : [],
      updatedAt: row.updated_at ? new Date(row.updated_at).toISOString() : null,
      previewState:
        row.published_revision == null
          ? ("draft" as const)
          : row.published_revision === row.revision
            ? ("published" as const)
            : ("stale" as const),
    })),
  };
}
