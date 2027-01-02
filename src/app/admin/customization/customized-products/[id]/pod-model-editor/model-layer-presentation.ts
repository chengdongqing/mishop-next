import {
  mockupSampleCrop,
  normalizedMockupSample,
  type MockupSampleRegion,
} from "@/modules/customization/mockup-sample";
import { imagePlacement } from "render-lattice/canvas";
import { normalizeMask, mockupHomography, projectMockupPoint } from "render-lattice/core";
import type { ICampaignLayer, IPerspectiveTransform } from "@pod/types/campaign";
import type { BoundingRect, Position } from "@pod/types/common";
import type { CompositeOverlay } from "render-lattice/canvas";

/** Business-only model editing state. Both native SVG and native Canvas see
 * exactly the same current rect, mask, perspective, frame source and label. */
export function modelLayerPresentation(
  layer: ICampaignLayer,
  overrides: {
    rect?: BoundingRect | null;
    mask?: Position | null;
    perspective?: IPerspectiveTransform | null;
  },
  previewArtwork: boolean,
  zoom: number,
  unavailableArtworkIds: readonly number[] = [],
) {
  const editing = layer.sample_editing;
  const rect = editing?.rect ?? overrides.rect ?? layer.rect;
  const mask =
    !editing && layer.mask_enabled
      ? (overrides.mask ??
        layer.mask_position ?? { left: 0, top: 0, width: rect.width, height: rect.height })
      : undefined;
  const perspective =
    !editing && layer.perspective_enabled
      ? (overrides.perspective ??
        resizeModelPerspective(layer.perspective_transform, layer.rect, rect))
      : undefined;
  const label = !editing && layer.type === "print" && !previewArtwork;
  const overlay: CompositeOverlay | undefined =
    (!editing && layer.mask_enabled) || label
      ? {
          fill: layer.mask_enabled ? "rgba(76,194,73,.5)" : "rgba(13,38,143,.5)",
          label: label
            ? { text: layer.title, fontSize: Math.max(rect.width * 0.08, 12 / zoom), color: "#fff" }
            : undefined,
        }
      : undefined;
  const source = label
    ? undefined
    : layer.type === "print" &&
        layer.artwork_id &&
        !unavailableArtworkIds.includes(layer.artwork_id)
      ? { kind: "artwork" as const, id: layer.artwork_id }
      : layer.url
        ? { kind: "image" as const, url: layer.url }
        : undefined;
  return {
    rect,
    mask,
    perspective,
    overlay,
    source,
    sampleRegion: !editing && layer.type === "print" ? layer.sample_region : undefined,
    artworkId: layer.artwork_id,
  };
}

/** The four perspective corners are stored in layer-local pixels, not ratios.
 * Resize those pixels from the original rectangle exactly once per gesture,
 * including when the perspective switch is temporarily off. */
export function resizeModelPerspective(
  perspective: IPerspectiveTransform | undefined,
  previous: Pick<BoundingRect, "width" | "height">,
  next: Pick<BoundingRect, "width" | "height">,
): IPerspectiveTransform | undefined {
  if (!perspective || (previous.width === next.width && previous.height === next.height))
    return perspective;
  if (!(previous.width > 0 && previous.height > 0 && next.width > 0 && next.height > 0))
    return perspective;
  const x = next.width / previous.width,
    y = next.height / previous.height;
  const point = (p: IPerspectiveTransform["tl"]) => ({ x: p.x * x, y: p.y * y });
  return {
    ...perspective,
    tl: point(perspective.tl),
    tr: point(perspective.tr),
    bl: point(perspective.bl),
    br: point(perspective.br),
  };
}

/** Selecting a source rectangle changes the preview layer's real bounds, not the
 * artwork document. Keep the artwork pixel scale and center for a free selection. */
export function applyModelSampleRegion(
  layer: ICampaignLayer,
  size: { width: number; height: number },
  sample: MockupSampleRegion | undefined,
) {
  const old = layer.rect;
  const prev = mockupSampleCrop(layer.sample_region, size) ?? { left: 0, top: 0, ...size };
  const next = mockupSampleCrop(sample, size) ?? { left: 0, top: 0, ...size };
  if (
    prev.left === next.left &&
    prev.top === next.top &&
    prev.width === next.width &&
    prev.height === next.height
  )
    return;
  const scale = Math.min(old.width / prev.width, old.height / prev.height);
  const width = next.width * scale,
    height = next.height * scale;
  if (!(width > 0 && height > 0)) return;
  const rect = {
    ...old,
    left: old.left + (old.width - width) / 2,
    top: old.top + (old.height - height) / 2,
    width,
    height,
  };
  layer.perspective_transform = resizeModelPerspective(layer.perspective_transform, old, rect);
  if (layer.mask_position) {
    const m = layer.mask_position,
      sx = width / old.width,
      sy = height / old.height;
    layer.mask_position = normalizeMask(
      { left: m.left * sx, top: m.top * sy, width: m.width * sx, height: m.height * sy },
      rect,
    );
  }
  layer.sample_region = sample;
  layer.rect = rect;
}
/** Turn a local mask into a source sample and rebase the controls to its visible
 * rectangle. No physical print dimensions or source artwork are changed. */
export function modelMaskSampleGeometry(
  layer: ICampaignLayer,
  size: { width: number; height: number },
) {
  const old = layer.rect,
    mask = normalizeMask(layer.mask_position, old);
  const { source: s, destination: d } = imagePlacement(
    size,
    old,
    "contain",
    mockupSampleCrop(layer.sample_region, size),
  );
  const left = Math.max(mask.left, d.left),
    top = Math.max(mask.top, d.top);
  const width = Math.min(mask.left + mask.width, d.left + d.width) - left;
  const height = Math.min(mask.top + mask.height, d.top + d.height) - top;
  if (!(width > 0 && height > 0)) return undefined;
  const sample = normalizedMockupSample(
    {
      left: s.left + ((left - d.left) * s.width) / d.width,
      top: s.top + ((top - d.top) * s.height) / d.height,
      width: (width * s.width) / d.width,
      height: (height * s.height) / d.height,
    },
    size,
  );
  return { sample, left, top, width, height };
}
export function useModelMaskAsSample(
  layer: ICampaignLayer,
  size: { width: number; height: number },
) {
  const geometry = modelMaskSampleGeometry(layer, size);
  if (!geometry) return false;
  const { sample, left, top, width, height } = geometry;
  const old = layer.rect;
  const theta = (old.angle * Math.PI) / 180,
    dx = left + width / 2 - old.width / 2,
    dy = top + height / 2 - old.height / 2;
  const rect = {
    ...old,
    left: old.left + old.width / 2 + dx * Math.cos(theta) - dy * Math.sin(theta) - width / 2,
    top: old.top + old.height / 2 + dx * Math.sin(theta) + dy * Math.cos(theta) - height / 2,
    width,
    height,
  };
  if (layer.perspective_transform) {
    const p = layer.perspective_transform,
      m = mockupHomography(old.width, old.height, p);
    const map = (x: number, y: number) => {
      const q = projectMockupPoint(m, { x: x + left, y: y + top });
      return { x: q.x - left, y: q.y - top };
    };
    layer.perspective_transform = {
      ...p,
      tl: map(0, 0),
      tr: map(width, 0),
      bl: map(0, height),
      br: map(width, height),
    };
  }
  layer.sample_region = sample;
  layer.rect = rect;
  layer.mask_position = undefined;
  layer.mask_enabled = false;
  layer.mask_editing = false;
  return true;
}

/** The original mask-edit interaction now selects from the entire original
 * artwork. The expanded frame is transient and cannot leak into saved models. */
export function beginModelSampleSelection(
  layer: ICampaignLayer,
  size: { width: number; height: number },
) {
  const old = layer.rect;
  const placement = imagePlacement(
    size,
    old,
    "contain",
    mockupSampleCrop(layer.sample_region, size),
  );
  const scale = placement.destination.width / placement.source.width;
  const width = size.width * scale,
    height = size.height * scale;
  const offsetX = placement.destination.left - placement.source.left * scale;
  const offsetY = placement.destination.top - placement.source.top * scale;
  const theta = (old.angle * Math.PI) / 180,
    dx = offsetX + width / 2 - old.width / 2,
    dy = offsetY + height / 2 - old.height / 2;
  const rect = {
    ...old,
    left: old.left + old.width / 2 + dx * Math.cos(theta) - dy * Math.sin(theta) - width / 2,
    top: old.top + old.height / 2 + dx * Math.sin(theta) + dy * Math.cos(theta) - height / 2,
    width,
    height,
  };
  const legacy = layer.mask_enabled ? modelMaskSampleGeometry(layer, size) : undefined;
  const selected = mockupSampleCrop(legacy ? legacy.sample : layer.sample_region, size) ?? {
    left: 0,
    top: 0,
    ...size,
  };
  layer.sample_editing = {
    rect,
    mask: normalizeMask(
      {
        left: selected.left * scale,
        top: selected.top * scale,
        width: selected.width * scale,
        height: selected.height * scale,
      },
      rect,
    ),
  };
  layer.mask_editing = true;
}
export function cancelModelSampleSelection(layer: ICampaignLayer) {
  delete layer.sample_editing;
  layer.mask_editing = false;
}
export function finishModelSampleSelection(layer: ICampaignLayer) {
  const draft = layer.sample_editing;
  if (!draft) return;
  const original = layer.rect;
  const box = draft.rect,
    mask = normalizeMask(draft.mask, box);
  const theta = (box.angle * Math.PI) / 180,
    dx = mask.left + mask.width / 2 - box.width / 2,
    dy = mask.top + mask.height / 2 - box.height / 2;
  const rect = {
    ...box,
    left: box.left + box.width / 2 + dx * Math.cos(theta) - dy * Math.sin(theta) - mask.width / 2,
    top: box.top + box.height / 2 + dx * Math.sin(theta) + dy * Math.cos(theta) - mask.height / 2,
    width: mask.width,
    height: mask.height,
  };
  layer.perspective_transform = resizeModelPerspective(layer.perspective_transform, original, rect);
  layer.sample_region = normalizedMockupSample(mask, box) ?? {
    left: 0,
    top: 0,
    width: 1,
    height: 1,
  };
  layer.rect = rect;
  layer.mask_enabled = false;
  layer.mask_position = undefined;
  cancelModelSampleSelection(layer);
}
