import { z } from "zod";
import { MAX_DYNAMIC_PAGE_ID } from "@/modules/products/presentation";
export {
  MAX_DYNAMIC_PAGE_ID,
  validDynamicPageId as isDynamicPageId,
  parseDynamicPageId,
} from "@/modules/products/presentation";
export type DynamicSourceFormat = "tsx" | "jsx" | "html";
export type DynamicPageArtifact = { js: string; css: string; html: string };
export type DynamicPagePayload = {
  name: string;
  format: DynamicSourceFormat;
  source: string;
  customCss: string;
  tailwind: boolean;
  artifact?: DynamicPageArtifact;
};
export type DynamicPageDraft = DynamicPagePayload & {
  id?: number;
  revision?: number;
};
export type StoredDynamicPageDraft = DynamicPageDraft & {
  id: number;
  revision: number;
  published: boolean;
  references: number;
};
export type DynamicPageSummary = Pick<
  StoredDynamicPageDraft,
  "id" | "name" | "format" | "published" | "references"
> & { revision?: number };
export type DynamicLibrary = { items: DynamicPageSummary[]; selected: number | null };
const artifact = z
  .object({
    js: z.string().max(500000),
    css: z.string().max(500000),
    html: z.string().max(100000),
  })
  .refine(({ js, css, html }) => js.length + css.length + html.length <= 1000000);
export const dynamicDraftInput = z
  .object({
    id: z.number().int().positive().max(MAX_DYNAMIC_PAGE_ID).optional(),
    name: z.string().trim().min(1).max(80),
    format: z.enum(["tsx", "jsx", "html"]),
    source: z
      .string()
      .max(100000)
      .refine((value) => !!value.trim()),
    customCss: z.string().max(100000),
    tailwind: z.boolean(),
    artifact: artifact.optional(),
    revision: z.number().int().positive().max(2147483646).optional(),
  })
  .refine(({ id, revision }) => (id === undefined) === (revision === undefined), {
    message: "Existing resources require both id and revision.",
  });
export type DynamicDraftError =
  | "forbidden"
  | "invalid"
  | "missing_product"
  | "not_configured"
  | "conflict"
  | "limit"
  | "referenced"
  | "unavailable";
export type DynamicDraftResult<T> = { ok: true; data: T } | { ok: false; error: DynamicDraftError };
