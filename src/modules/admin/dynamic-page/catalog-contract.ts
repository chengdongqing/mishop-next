import { z } from "zod";
export const dynamicCatalogQuery = z.object({
  page: z.number().int().min(1).max(1000000).default(1),
  pageSize: z
    .union([z.literal(10), z.literal(12), z.literal(24), z.literal(36), z.literal(48)])
    .default(12),
  search: z.string().trim().max(100).default(""),
});
export type DynamicCatalogQuery = z.input<typeof dynamicCatalogQuery>;
export type DynamicCatalogPage<T> = { items: T[]; total: number; page: number; pageSize: number };
