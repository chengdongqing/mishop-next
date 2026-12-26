import {
  nativePresentationSchema,
  type NativeProductPresentation,
  type PresentationArtwork,
  type PresentationSku,
} from "./product-presentation-model";
import { z } from "zod";
export const maxProductDesigns = 50;
const id = z.number().int().positive().safe();
export const saveProductCustomizationSchema = z
  .object({
    productId: id,
    revision: z.number().int().min(0).max(4_294_967_294),
    artworkIds: z.array(id.max(4_294_967_295)).max(maxProductDesigns),
    presentation: nativePresentationSchema.optional(),
  })
  .strict()
  .refine(({ artworkIds }) => new Set(artworkIds).size === artworkIds.length, {
    message: "不能重复关联同一个设计",
  });
export type SaveProductCustomization = z.infer<typeof saveProductCustomizationSchema>;
export const draftArtworkDetailsSchema = z
  .object({
    productId: id,
    artworkIds: z.array(id.max(4_294_967_295)).max(maxProductDesigns),
  })
  .strict()
  .refine(({ artworkIds }) => new Set(artworkIds).size === artworkIds.length);

export type DesignOption = {
  id: number;
  name: string;
  previewUrl?: string;
  width?: number;
  height?: number;
};
export type ProductCustomizationDraft = {
  product: { id: number; name: string; enabled: boolean; price?: string; imageUrl?: string };
  revision: number;
  designs: DesignOption[];
  editable: boolean;
  publishable: boolean;
  presentationAvailable: boolean;
  presentation: NativeProductPresentation;
  skus: PresentationSku[];
  artworkDetails: PresentationArtwork[];
  previewState: "draft" | "published" | "stale";
};
