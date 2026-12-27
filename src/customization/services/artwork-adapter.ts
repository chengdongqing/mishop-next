import type { ArtworkDetail, ArtworkSummary, CategoryDto } from "@pod/contracts/api/v1";
import type { IArtwork, IArtworkCategory, IBasicArtwork } from "@pod/types/artwork";

function epoch(value: string | null) {
  return value ? Math.floor(new Date(value).getTime() / 1000) : 0;
}

/** Keep the existing editor's in-memory renderer and component contract
 * during its Zustand refactor. New server DTOs never depend on this legacy
 * shape. Remove these adapters when callers accept the canonical contract. */
export function legacyArtworkSummary(value: ArtworkSummary): IBasicArtwork {
  const status =
    value.status === "needsUpdate" ? "to_be_updated" : value.status === "active" ? "1" : "0";
  return {
    id: value.id,
    name: value.name,
    category_id: value.categoryId,
    width: value.width,
    high: value.height,
    style: value.style,
    type: value.type,
    publish: value.published,
    status,
    update: value.updateRequired,
    preview_image: value.previewImageUrl || "",
    thumb_image: value.thumbnailUrl || undefined,
    createtime: epoch(value.createdAt),
    updatetime: epoch(value.updatedAt),
  };
}

export function legacyArtwork(value: ArtworkDetail): IArtwork {
  const { document } = value;
  // V1 explicitly retains the existing version-1 nested renderer document.
  // Type assertions are localized at its compatibility boundary.
  return {
    ...legacyArtworkSummary(value),
    templates: document.templates as unknown as IArtwork["templates"],
    clipart_categories: value.resources as unknown as IArtwork["clipart_categories"],
    plan_config: document.planConfig as unknown as IArtwork["plan_config"],
    ...(document.imagePool && { img_pool: document.imagePool }),
    ...(document.simpleTemplates && {
      simple_templates: document.simpleTemplates as unknown as IArtwork["simple_templates"],
    }),
  };
}

export function legacyArtworkCategory(value: CategoryDto): IArtworkCategory {
  return {
    id: value.id,
    name: value.name,
    pid: value.parentId ?? 0,
    createtime: epoch(value.createdAt),
    children: value.children.map(legacyArtworkCategory),
  };
}
