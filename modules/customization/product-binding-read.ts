import "server-only";
import type { RowDataPacket } from "mysql2/promise";
import { getDatabase } from "@/infrastructure/database";
import { customizationPermission } from "@pod/server/auth";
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
  enabled: 0 | 1;
  revision: number | null;
  published_revision: number | null;
  designCount: number | string;
};
const limit = 25;

export async function listCustomizationProducts(
  page: number,
  query: string,
  mode: "configured" | "available" = "configured",
) {
  const permission = await reader();
  if (mode === "available" && permission !== "editor") forbidden();
  const q = query.trim().slice(0, 100);
  const selector = mode === "available" ? "c.product_id IS NULL" : "c.product_id IS NOT NULL";
  const database = getDatabase().$client;
  const [[count], [rows]] = await Promise.all([
    database.execute<(RowDataPacket & { total: number | string })[]>(
      `SELECT COUNT(*) AS total FROM products p LEFT JOIN product_customization_configs c ON c.product_id=p.id WHERE ${selector} AND p.name LIKE ?`,
      ["%" + q + "%"],
    ),
    database.execute<ProductRow[]>(
      `SELECT p.id,p.name,p.enabled,c.revision,c.published_revision,(SELECT COUNT(*) FROM product_customization_designs d WHERE d.product_id=p.id) AS designCount FROM products p LEFT JOIN product_customization_configs c ON c.product_id=p.id WHERE ${selector} AND p.name LIKE ? ORDER BY p.id DESC LIMIT ? OFFSET ?`,
      ["%" + q + "%", limit, (page - 1) * limit],
    ),
  ]);
  return {
    editable: permission === "editor",
    total: Number(count[0]?.total ?? 0),
    pageSize: limit,
    products: rows.map((row) => ({
      id: Number(row.id),
      name: row.name,
      enabled: !!row.enabled,
      revision: row.revision ?? 0,
      designCount: Number(row.designCount),
      previewState:
        row.published_revision == null
          ? ("draft" as const)
          : row.published_revision === row.revision
            ? ("published" as const)
            : ("stale" as const),
    })),
  };
}
