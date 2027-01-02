import {
  mapClipartPlacement,
  resolveClipartPlacement,
} from "../../utils/artwork/clipart-placement";
import { mapUploadPlacement, uploadRepositionToWorld } from "../../utils/artwork/upload-placement";
import type { BoundingRect } from "../../types/common";
import { resolveNativeTextChoices } from "../../contracts/api/native-text-choices";
import {
  isNativeBuyerUploadLayer,
  nativeUploadShape,
  nativeUploadIdValid,
  placementTools,
  verifiedUploadPlacement,
  validUploadAnswer,
} from "../../contracts/api/native-buyer-upload";
import { createPublicKey, verify } from "node:crypto";
import { join } from "node:path";
import sharp from "sharp";
import { FontType } from "../../enums/layer";
import { lighting, type Lighting } from "../../utils/artwork/material";
import { createFontCoverage } from "./font-coverage.ts";
import { getText } from "../../utils/artwork/textLayerUtils.ts";
import type { IArtwork, IArtworkLayer } from "../../types/artwork";
import type {
  PodRuntimeArtifact,
  RuntimeSelection,
  RuntimeValidation,
} from "../../contracts/api/pod-runtime";
import {
  canonicalRuntimeJson,
  validateRuntimeSelection,
  validateRuntimeSku,
} from "../portable/runtime-artifact.ts";
import { canonicalHandoffSelection } from "../portable/runtime-handoff.ts";
import { loadRuntimeArtifact, loadRuntimeAsset } from "../portable/runtime-files.ts";
import { boundedRead, readJson, trustedDirectory } from "./files.ts";
import {
  digest,
  exactKeys,
  positiveId,
  record,
  type OrderPaidEvent,
  type Data,
  type FailureCode,
} from "./protocol.ts";
import type { ProductionConfig } from "./config.ts";

export class ProductionError extends Error {
  code: FailureCode;
  artworkId?: number;
  templateId?: number;
  layerId?: number;
  constructor(code: FailureCode, message: string) {
    super(message);
    this.code = code;
    this.name = "ProductionError";
  }
}
function fail(code: FailureCode, message: string): never {
  throw new ProductionError(code, message);
}
const canonicalDigest = (data: unknown) => digest(canonicalRuntimeJson(data));
const obj = (x: unknown): Data =>
  x && typeof x === "object" && !Array.isArray(x) ? (x as Data) : {};
const rows = (x: unknown): Data[] => (Array.isArray(x) ? x.map(obj) : []);
const flag = (x: unknown) => x === true || x === 1 || x === "1" || x === "true";
const number = (x: unknown) => (typeof x === "number" ? x : Number(x));
/** Parse the frozen geometry without loosening the existing validation. */
const clipartRect = (data: Data): BoundingRect => ({
  left: number(data.left),
  top: number(data.top),
  width: number(data.width),
  height: number(data.height),
  angle: number(data.angle ?? 0),
  originX: data.originX === "center" || data.originX === "right" ? data.originX : "left",
  originY: data.originY === "center" || data.originY === "bottom" ? data.originY : "top",
});

const bool = (x: unknown) => flag(x);
export interface ProfileRegion {
  printAreaId: number;
  widthMm: number;
  heightMm: number;
  dpi: number;
  widthPx: number;
  heightPx: number;
}
export interface PrintRegionPlan extends ProfileRegion {
  artworkId: number;
  templateId: number;
  artwork: IArtwork;
  layers: IArtworkLayer[];
}
export interface PrintPlan {
  v: 1;
  event: OrderPaidEvent;
  profileDigest: string;
  assetsDigest: string;
  regions: PrintRegionPlan[];
  /** Candidate only: never selected by the normal host payment/checkout path. */
  renderProfile?: "native-static-experimental-v1";
  qualityWarnings?: readonly (
    | "source_resolution"
    | "image_transform"
    | "nested_groups"
    | "image_aspect"
  )[];
}
export const MAX_REGION_PIXELS = 40_000_000;
export const MAX_JOB_PIXELS = 80_000_000;
export const MAX_PLAN_BYTES = 24 * 1024 * 1024;

function printProfile(raw: unknown, revision: string) {
  const p = record(raw);
  exactKeys(p, ["v", "designRevision", "regions"]);
  if (
    p.v !== 1 ||
    p.designRevision !== revision ||
    !Array.isArray(p.regions) ||
    p.regions.length < 1 ||
    p.regions.length > 30
  )
    fail("unsupported_design", "explicit revision print profile required");
  const seen = new Set<number>();
  return (p.regions as unknown[]).map((item) => {
    const r = record(item);
    exactKeys(r, ["printAreaId", "widthMm", "heightMm", "dpi"]);
    if (
      !positiveId(r.printAreaId) ||
      seen.has(r.printAreaId) ||
      typeof r.widthMm !== "number" ||
      typeof r.heightMm !== "number" ||
      !Number.isFinite(r.widthMm) ||
      !Number.isFinite(r.heightMm) ||
      r.widthMm <= 0 ||
      r.heightMm <= 0 ||
      typeof r.dpi !== "number" ||
      !Number.isInteger(r.dpi) ||
      r.dpi < 300 ||
      r.dpi > 600
    )
      fail("unsupported_design", "invalid print physical dimensions or DPI");
    const printAreaId = r.printAreaId as number,
      widthMm = r.widthMm as number,
      heightMm = r.heightMm as number,
      dpi = r.dpi as number;
    seen.add(printAreaId);
    const widthPx = Math.round((widthMm / 25.4) * dpi),
      heightPx = Math.round((heightMm / 25.4) * dpi);
    if (
      widthPx < 1 ||
      heightPx < 1 ||
      widthPx > 12000 ||
      heightPx > 12000 ||
      widthPx * heightPx > MAX_REGION_PIXELS
    )
      fail("unsupported_design", "print resolution exceeds memory limits");
    return { printAreaId, widthMm, heightMm, dpi, widthPx, heightPx };
  });
}
export { printProfile };

/** POD owns immutable buyer record; host sends only signed references and hashes. */
async function verifiedSelection(
  event: OrderPaidEvent,
  config: ProductionConfig,
  artifact: PodRuntimeArtifact,
) {
  const buyer = await trustedDirectory(config.buyerRoot);
  const raw = record(await readJson(join(buyer, event.customizationId + ".json")));
  exactKeys(raw, [
    "kind",
    "version",
    "customizationId",
    "challenge",
    "selection",
    "validation",
    "artifactRevision",
    "assetsDigest",
    "status",
    "productionProof",
    "receipt",
  ]);
  if (
    raw.kind !== "mishop.pod.native-customization" ||
    raw.version !== 1 ||
    raw.customizationId !== event.customizationId ||
    raw.artifactRevision !== event.designRevision ||
    raw.status !== "validated-preview" ||
    raw.productionProof !== null
  )
    fail("validation_failed", "invalid immutable POD customization");
  const { receipt, ...stored } = raw;
  if (
    canonicalDigest(stored) !== event.snapshotDigest ||
    canonicalDigest(raw.selection) !== event.selectionDigest ||
    canonicalDigest(artifact.assets) !== raw.assetsDigest
  )
    fail("validation_failed", "customization or asset digest changed");
  const r = record(receipt);
  exactKeys(r, ["payload", "signature"]);
  const p = record(r.payload),
    c = record(raw.challenge);
  const keys = [
    "hostProductId",
    "hostSkuId",
    "campaignId",
    "podProductId",
    "designRevision",
  ] as const;
  if (
    p.kind !== "mishop.pod.buyer-customization" ||
    p.version !== 1 ||
    p.issuer !== config.podOrigin ||
    p.audience !== config.hostOrigin ||
    c.issuer !== config.hostOrigin ||
    c.audience !== config.podOrigin ||
    p.customizationId !== event.customizationId ||
    p.selectionDigest !== event.selectionDigest ||
    p.snapshotDigest !== event.snapshotDigest ||
    p.status !== "validated-preview" ||
    p.productionProof !== null ||
    keys.some((k) => p[k] !== event[k] || c[k] !== event[k]) ||
    p.challenge !== c.challenge ||
    p.podSkuId !== c.podSkuId ||
    typeof r.signature !== "string" ||
    !/^[A-Za-z0-9_-]{86}$/.test(r.signature)
  )
    fail("validation_failed", "buyer receipt does not bind the paid host line");
  const key = createPublicKey(
    (await boundedRead(config.receiptPublicKeyFile, 16384)).toString("utf8"),
  );
  if (
    key.asymmetricKeyType !== "ed25519" ||
    !verify(
      null,
      Buffer.from(canonicalRuntimeJson(p)),
      key,
      Buffer.from(r.signature as string, "base64url"),
    )
  )
    fail("validation_failed", "invalid signed buyer receipt");
  const selection = canonicalHandoffSelection(artifact, raw.selection);
  if (canonicalDigest(selection) !== event.selectionDigest || selection.podSkuId !== c.podSkuId)
    fail("validation_failed", "selection normalization changed");
  const validation = validateRuntimeSelection(artifact, selection);
  if (canonicalDigest(validation) !== canonicalDigest(raw.validation))
    fail("validation_failed", "conditional visibility changed");
  return { selection, validation, assetsDigest: raw.assetsDigest as string };
}

export type LoadedAsset = {
  data: string;
  mime: string;
  width?: number;
  height?: number;
  sha256: string;
};
function embedMaterialMaps(
  tools: Record<string, unknown>,
  assets: ReadonlyMap<string, LoadedAsset>,
) {
  const material = obj(tools.material),
    surface = obj(material.surface),
    maps = obj(surface.maps);
  for (const [slot, url] of Object.entries(maps)) {
    if (
      ![
        "baseColor",
        "normal",
        "height",
        "roughness",
        "metallic",
        "occlusion",
        "emission",
        "opacity",
      ].includes(slot) ||
      typeof url !== "string"
    )
      fail("unsupported_design", "invalid material texture");
    const asset = assets.get(url as string);
    if (!asset || !["image/png", "image/jpeg", "image/webp"].includes(asset.mime))
      fail("asset_missing", "material texture not in approved image assets");
    maps[slot] = asset!.data;
  }
}
async function verifiedAssets(artifact: PodRuntimeArtifact, root: string) {
  const map = new Map<string, LoadedAsset>();
  let total = 0;
  for (const asset of artifact.assets) {
    total += asset.bytes;
    if (total > 64 * 1024 * 1024) fail("asset_missing", "production asset budget exceeded");
    let loaded;
    try {
      loaded = await loadRuntimeAsset(root, asset.file);
    } catch {
      fail("asset_missing", "missing or changed approved asset");
    }
    if (
      loaded!.bytes.length !== asset.bytes ||
      loaded!.mime !== asset.mime ||
      digest(loaded!.bytes) !== asset.sha256
    )
      fail("asset_missing", "asset digest mismatch");
    const data = `data:${asset.mime};base64,${loaded!.bytes.toString("base64")}`;
    const metadata: { width?: number; height?: number } = asset.mime.startsWith("image/")
      ? await sharp(loaded!.bytes, { limitInputPixels: 40_000_000 }).metadata()
      : {};
    map.set(asset.source, {
      data,
      mime: asset.mime,
      width: metadata.width,
      height: metadata.height,
      sha256: asset.sha256,
    });
  }
  return map;
}
const color = (value: unknown) =>
  typeof value === "string" &&
  (/^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/.test(value) || value === "transparent");
function visibleLayerSet(report: RuntimeValidation, artworkId: number, templateId: number) {
  const d = report.designs.find((r) => r.artworkId === artworkId && r.templateId === templateId);
  if (!d) fail("validation_failed", "missing renderer visibility report");
  return new Set(d!.visibleCanvasLayerIds);
}
function materializeLayers(
  rawLayers: Data[],
  resources: Data[],
  answers: RuntimeSelection["designs"][number]["answers"],
  visible: Set<number>,
  assets: Map<string, LoadedAsset>,
  sx: number,
  sy: number,
  experimental: boolean,
  qualityWarnings?: Set<"source_resolution" | "image_transform" | "nested_groups" | "image_aspect">,
) {
  const note = new Map(answers.map((a) => [a.layerId, a.value ?? {}])),
    fonts = new Map<string, string>(),
    coverage = new Map<string, ReturnType<typeof createFontCoverage>>();
  const chosen: Data[] = [];
  const option = (category: unknown, id: unknown) =>
    rows(resources.find((r) => r.id === category)?.list).find((r) => r.id === id);
  function embedImage(source: unknown, tools: Data, explicitTransform = false) {
    const a = typeof source === "string" ? assets.get(source) : undefined;
    if (!a || !a.mime.startsWith("image/") || !a.width || !a.height)
      fail("asset_missing", "approved raster asset unavailable");
    const targetW = Math.ceil(number(tools.width) * sx),
      targetH = Math.ceil(number(tools.height) * sy);
    if (a!.width! < targetW || a!.height! < targetH) {
      if (!qualityWarnings) fail("unsupported_design", "source image resolution below print DPI");
      qualityWarnings.add("source_resolution");
    }
    if (
      !explicitTransform &&
      Math.abs(a!.width! / a!.height! - number(tools.width) / number(tools.height)) > 0.002
    ) {
      // Native ImageLayer uses preserveAspectRatio="none" against the authored
      // rectangle. Preserve that exact visual in operator export only.
      if (!qualityWarnings)
        fail("unsupported_design", "image aspect ratio/crop requires verified native reposition");
      qualityWarnings.add("image_aspect");
    }
    return a!.data;
  }
  /** Resolve native clipart/group selection and materialize authored relative
   * reposition exactly like calculateRect. Shared images support only a direct
   * static/clipart/group source, never uploads, maps, remote assets or chains. */
  const resolveImage = (
    raw: Data,
    shared = false,
  ): {
    source: unknown;
    selected?: Data;
    reposition?: Data;
    updated: boolean;
    buyerUpload?: boolean;
    sourceTools: Data;
  } => {
    const p = obj(raw.property),
      tools = obj(raw.tools),
      cfg = obj(p.individuation_image),
      mode = Number(cfg.option ?? 0),
      value = obj(note.get(Number(raw.layer_id ?? raw.id)));
    if (
      mode === 3 &&
      !shared &&
      isNativeBuyerUploadLayer(raw) &&
      nativeUploadIdValid(value.uploadId)
    ) {
      const source = "buyer-upload:" + value.uploadId;
      if (!assets.has(source)) fail("asset_missing", "Private buyer upload not verified");
      return { source, updated: true, buyerUpload: true, sourceTools: tools };
    }
    if (
      mode === 3 &&
      !shared &&
      isNativeBuyerUploadLayer(raw) &&
      !value.uploadId &&
      !obj(p.imageUpload).requiredOn &&
      typeof raw.url === "string" &&
      assets.has(raw.url)
    )
      return { source: raw.url, updated: false, buyerUpload: true, sourceTools: tools };
    if (p.imageUpload || p.map || p.imageText || raw.__uploaded_url || raw.__image_updated)
      fail("unsupported_design", "dynamic buyer image requires separate asset ownership proof");
    if (mode === 4) {
      if (shared) fail("unsupported_design", "shared image chains require a verifier");
      const target = rawLayers.find(
        (l) => Number(l.layer_id ?? l.id) === Number(obj(p.anotherLayer).layer),
      );
      if (
        !target ||
        target.type !== "image" ||
        Number(target.layer_id ?? target.id) === Number(raw.layer_id ?? raw.id)
      )
        fail("validation_failed", "shared image source unavailable");
      const resolved = resolveImage(target!, true);
      let reposition: Data | undefined;
      if (resolved.updated) {
        const r = resolved.reposition,
          targetTools = resolved.sourceTools;
        if (r) {
          // Shared preview and production use the same center mapping.
          reposition = {
            ...mapClipartPlacement(clipartRect(targetTools), clipartRect(tools), {
              left: number(r.left),
              top: number(r.top),
              width: number(r.width),
              height: number(r.height),
              angle: number(r.angle),
            }),
          };
        } else
          reposition = {
            width: tools.width,
            height: (number(tools.width) * number(targetTools.height)) / number(targetTools.width),
            left: 0,
            top: 0,
            angle: 0,
          };
      }
      return { ...resolved, reposition, sourceTools: tools };
    }
    if (![0, 1, 2].includes(mode))
      fail("unsupported_design", "image mode requires dynamic asset verifier");
    let selected: Data | undefined;
    if (mode === 1) {
      const c = obj(obj(p.clipart).category),
        pick = value.id ?? c.valueDefault;
      if (pick) {
        selected = option(c.valueCategoryId, pick);
        if (!selected) fail("validation_failed", "unresolved clipart option");
      }
    }
    if (mode === 2) {
      const c = obj(obj(p.clipartGroup).group),
        pick = value.id ?? c.valueDefault;
      if (pick) {
        selected = resources
          .filter((r) => r.pid === c.valueCategoryId)
          .flatMap((r) => rows(r.list))
          .find((r) => r.id === pick);
        if (!selected) fail("validation_failed", "unresolved clipart group option");
      }
    }
    const source = selected?.image_url ?? selected?.image ?? raw.url;
    const reposition = selected
      ? mode === 1
        ? obj(tools.clipart_reposition)
        : obj(obj(tools.grouped_reposition)[String(selected.relation_id)])
      : undefined;
    if (selected) {
      const asset = typeof source === "string" ? assets.get(source) : undefined;
      if (
        !asset ||
        number(selected.width) !== asset.width ||
        number(selected.height) !== asset.height
      )
        fail(
          "unsupported_design",
          "clipart resource dimensions differ from authenticated source image",
        );
    }
    return {
      source,
      selected,
      reposition: reposition && Object.keys(reposition).length ? reposition : undefined,
      updated: !!selected,
      sourceTools: tools,
    };
  };
  function printUploadShape(config: unknown) {
    const shape = nativeUploadShape(config);
    if (!shape) return undefined;
    const source = shape.type === 1 ? shape.libraryShapeUrl : shape.uploadShapeUrl;
    const asset = assets.get(source);
    if (!asset?.mime.startsWith("image/") || !asset.width || !asset.height)
      fail("asset_missing", "approved upload shape unavailable");
    return shape.type === 1
      ? { ...shape, libraryShapeUrl: asset.data }
      : { ...shape, uploadShapeUrl: asset.data };
  }
  function applyResolvedImage(layer: Data, tools: Data, p: Data) {
    const resolved = resolveImage(layer);
    const r = resolved.reposition;
    if (r) {
      if (
        ["width", "height", "left", "top", "angle"].some(
          (k) => !Number.isFinite(number(r[k])) || Math.abs(number(r[k])) > 1_000_000,
        ) ||
        number(r.width) <= 0 ||
        number(r.height) <= 0 ||
        Math.abs(number(r.angle)) > 360
      )
        fail("unsupported_design", "invalid clipart reposition geometry");
      const geometry = resolveClipartPlacement(clipartRect(tools), {
        left: number(r.left),
        top: number(r.top),
        width: number(r.width),
        height: number(r.height),
        angle: number(r.angle),
      });
      Object.assign(tools, {
        width: geometry.width,
        height: geometry.height,
        left: geometry.left,
        top: geometry.top,
        angle: geometry.angle,
      });
    }
    layer.url = embedImage(resolved.source, tools, !!r || !!resolved.buyerUpload);
    const shape = resolved.buyerUpload ? printUploadShape(p.imageUpload) : undefined;
    if (resolved.buyerUpload) {
      if (shape) p.imageUpload = { type: 2, customShape: shape };
      else delete p.imageUpload;
    }
    delete tools.clipart_reposition;
    delete tools.grouped_reposition;
    delete p.anotherLayer;
    p.individuation_image = { ...obj(p.individuation_image), option: shape ? 3 : 0 };
  }
  // Resolve a direct shared upload against the source answer, even when the
  // source itself is hidden. Freeze each frame independently for the SVG worker.
  function repositionSource(layer: Data) {
    const property = obj(layer.property);
    const source =
      Number(obj(property.individuation_image).option) === 4
        ? rawLayers.find(
            (item) => Number(item.layer_id ?? item.id) === Number(obj(property.anotherLayer).layer),
          )
        : layer;
    return source &&
      isNativeBuyerUploadLayer(source) &&
      Number(obj(obj(source.property).imageUpload).type) === 3
      ? source
      : undefined;
  }
  function applyUploadPlacement(layer: Data, source: Data, tools: Data, p: Data) {
    const answer = obj(note.get(Number(source.layer_id ?? source.id)));
    if (!validUploadAnswer(source, answer)) fail("validation_failed", "Invalid positioned upload");
    if (!nativeUploadIdValid(answer.uploadId)) {
      if (obj(obj(source.property).imageUpload).requiredOn)
        fail("validation_failed", "Missing positioned upload");
      if (!source.url) return false;
      layer.url = embedImage(source.url, tools, true);
    } else {
      const key = "buyer-upload:" + answer.uploadId;
      const asset = assets.get(key);
      if (!asset?.width || !asset.height)
        fail("asset_missing", "Private buyer upload not verified");
      const rect = verifiedUploadPlacement(answer.placement, {
        width: asset.width,
        height: asset.height,
      });
      const frame = clipartRect(tools);
      const local = mapUploadPlacement(frame, {
        ...clipartRect(obj(source.tools)),
        ...placementTools(rect),
      });
      if (!local) fail("validation_failed", "Invalid positioned upload frame");
      const placement = layer === source ? rect : uploadRepositionToWorld(frame, local);
      if (
        Object.values(placement).some(
          (v) => typeof v === "number" && (!Number.isFinite(v) || Math.abs(v) > 1_000_000),
        )
      )
        fail("validation_failed", "Invalid mapped placement");
      layer.url = embedImage(key, { ...placement }, true);
      Object.assign(tools, placementTools(placement));
    }
    delete p.anotherLayer;
    p.individuation_image = { option: 3 };
    const shape = printUploadShape(obj(source.property).imageUpload);
    p.imageUpload = { type: 3, ...(shape ? { customShape: shape } : {}) };
    return true;
  }
  const groupsAllowed = experimental || !!qualityWarnings;
  if (groupsAllowed) {
    const byId = new Map(rawLayers.map((l) => [Number(l.layer_id ?? l.id), l]));
    if (byId.size !== rawLayers.length || [...byId.keys()].some((id) => !positiveId(id)))
      fail("validation_failed", "invalid or duplicate group graph layer IDs");
    for (const child of rawLayers) {
      const seen = new Set([Number(child.layer_id ?? child.id)]);
      let parent = Number(child.pid || 0);
      while (parent) {
        const group = byId.get(parent);
        if (seen.has(parent) || group?.type !== "group")
          fail("validation_failed", "invalid nested group graph");
        seen.add(parent);
        parent = Number(group!.pid || 0);
      }
    }
  }
  for (const original of rawLayers) {
    const id = Number(original.layer_id ?? original.id);
    try {
      // Native groups organize absolute child geometry; only the candidate
      // profile may flatten a verified graph. The stable path is unchanged.
      if (!groupsAllowed && (number(original.pid || 0) !== 0 || original.type === "group"))
        fail("unsupported_design", "nested groups need a production transform verifier");
      if (groupsAllowed && original.type === "group") {
        qualityWarnings?.add("nested_groups");
        continue;
      }
      if (!visible.has(id)) continue;
      const layer = structuredClone(original),
        tools = obj(layer.tools),
        p = obj(layer.property),
        value = obj(note.get(id));
      const uploadSource = layer.type === "image" ? repositionSource(layer) : undefined;
      if (layer.type !== "text" && layer.type !== "paragraph") embedMaterialMaps(tools, assets);
      if (
        !positiveId(layer.id) ||
        !Number.isFinite(number(layer.index_layer)) ||
        !(
          experimental ? ["text", "paragraph", "image", "color"] : ["text", "image", "color"]
        ).includes(String(layer.type)) ||
        ["left", "top", "width", "height", "angle"].some(
          (k) => !Number.isFinite(number(tools[k])),
        ) ||
        number(tools.width) <= 0 ||
        number(tools.height) <= 0 ||
        Object.keys(tools).some(
          (k) =>
            k.startsWith("__") &&
            !(experimental && layer.type === "paragraph" && k === "__fontSize"),
        ) ||
        (p.anotherLayer &&
          !(uploadSource && uploadSource !== layer) &&
          !(
            experimental &&
            layer.type === "image" &&
            Number(obj(p.individuation_image).option) === 4
          )) ||
        rows(layer.multiple_control).length ||
        (bool(tools.shadowEnabled) &&
          tools.shadowBlur !== undefined &&
          (!Number.isFinite(number(tools.shadowBlur)) ||
            number(tools.shadowBlur) < 0 ||
            number(tools.shadowBlur) > 999))
      )
        fail("unsupported_design", "unverified layer geometry or effects");
      // Render the authored material and shadows in the same PNG as the
      // customer preview; never discard valid appearance settings.
      delete p.condition;
      layer.visible = true;
      if (groupsAllowed) layer.pid = 0;
      if (layer.type === "text" || (experimental && layer.type === "paragraph")) {
        const paragraph = layer.type === "paragraph";
        const cfg = obj(paragraph ? p.individuation_paragraph : p.individuation_text),
          base = obj(paragraph ? p.base_paragraph : p.base_text);
        if (
          (base.scaleOn &&
            (paragraph ||
              !Number.isFinite(number(base.fixedWidth)) ||
              number(base.fixedWidth) <= 0)) ||
          base.backgroundEnabled ||
          base.option === 2 ||
          cfg.inputType === 3 ||
          (!experimental &&
            (bool(tools.curveEnable) || bool(tools.skewEnable) || bool(tools.strokeEnable))) ||
          (experimental &&
            ((bool(tools.curveEnable) &&
              (paragraph ||
                !Number.isFinite(number(tools.curveRadius)) ||
                number(tools.curveRadius) === 0 ||
                Math.abs(number(tools.curveRadius)) > 200)) ||
              (bool(tools.skewEnable) &&
                ["skewX", "skewY"].some(
                  (k) =>
                    !Number.isFinite(number(tools[k] ?? 0)) || Math.abs(number(tools[k] ?? 0)) > 60,
                )) ||
              (bool(tools.strokeEnable) &&
                (!color(tools.stroke) ||
                  !Number.isFinite(number(tools.strokeWidth)) ||
                  number(tools.strokeWidth) < 0 ||
                  number(tools.strokeWidth) > number(tools.fontSize))) ||
              (paragraph &&
                (!Number.isFinite(number(tools.lineHeight ?? 1)) ||
                  number(tools.lineHeight ?? 1) <= 0 ||
                  number(tools.lineHeight ?? 1) > 5)) ||
              (tools.__fontSize !== undefined &&
                (!Number.isFinite(number(tools.__fontSize)) ||
                  number(tools.__fontSize) <= 0 ||
                  number(tools.__fontSize) > number(tools.fontSize))) ||
              (tools.letterSpacing !== undefined &&
                (!Number.isFinite(number(tools.letterSpacing)) ||
                  Math.abs(number(tools.letterSpacing)) > 1000)))) ||
          !color(tools.fill) ||
          !Number.isFinite(number(tools.fontSize)) ||
          number(tools.fontSize) <= 0
        )
          fail(
            "unsupported_design",
            "text effects/autosize/shared/date require production verification",
          );
        const selectedStyle = resolveNativeTextChoices(layer, resources, value);
        if (selectedStyle.material) tools.material = selectedStyle.material.effect;
        else if (value.materialId === null) delete tools.material;
        embedMaterialMaps(tools, assets);
        if (selectedStyle.color !== undefined) {
          tools.fill = selectedStyle.color;
          if (obj(p.fixedMaterial).enabled && tools.material)
            obj(tools.material).color = selectedStyle.color;
        }
        if (selectedStyle.font) {
          const selectedAsset = assets.get(selectedStyle.font.url);
          if (!selectedAsset?.mime.startsWith("font/"))
            fail("asset_missing", "Released font selection is not an approved font asset");
          // Hash-derived alias prevents CSS injection/name collisions while using
          // exactly the approved byte-identical font (not a system fallback).
          tools.fontFamily = "BuyerFont-" + selectedAsset!.sha256.slice(0, 32);
          tools.fontUrl = selectedStyle.font.url;
        }
        // System fonts are rendered by the browser using its installed fonts and
        // ordinary fallback. They do not reference an embedded asset.
        const systemFont =
          !selectedStyle.font && Number(tools.fontType) === FontType.SYSTEM_FONT && !tools.fontUrl;
        const text = value.text ?? tools.text;
        if (
          typeof text !== "string" ||
          text.length > 2000 ||
          (!experimental && !systemFont && !/^[\x20-\x7e]*$/.test(text)) ||
          (systemFont && !paragraph && /[\r\n]/.test(text)) ||
          (experimental && !paragraph && /[\r\n]/.test(text))
        )
          fail(
            "unsupported_design",
            "production text requires vetted glyph coverage (ASCII profile v1)",
          );
        // The customer form intentionally falls back to the authored text when empty.
        tools.text = text || (typeof base.text === "string" ? base.text : "");
        // A personalized paragraph must be re-fit with the real approved font
        // in the isolated renderer, not against an arbitrary system fallback.
        if (experimental && paragraph && value.text !== undefined) delete tools.__fontSize;
        delete cfg.layerToggleOn;
        if (systemFont) {
          // Retain the authored font name; never create a fake downloadable asset.
          delete tools.fontUrl;
        } else {
          const font = typeof tools.fontUrl === "string" ? assets.get(tools.fontUrl) : undefined;
          if (
            !font ||
            !font.mime.startsWith("font/") ||
            typeof tools.fontFamily !== "string" ||
            !/^[A-Za-z0-9 _-]{1,80}$/.test(tools.fontFamily)
          )
            fail("asset_missing", "text requires an approved embedded font file");
          const previous = fonts.get(tools.fontFamily as string);
          if (previous && previous !== font!.sha256)
            fail("unsupported_design", "font family maps to multiple files");
          fonts.set(tools.fontFamily as string, font!.sha256);
          if (experimental || selectedStyle.font) {
            let covers = coverage.get(font!.sha256);
            if (!covers) {
              try {
                if (coverage.size >= 32)
                  fail("asset_missing", "candidate approved font budget exceeded");
                const raw = Buffer.from(font!.data.slice(font!.data.indexOf(",") + 1), "base64");
                if (digest(raw) !== font!.sha256)
                  fail("asset_missing", "embedded approved font bytes changed");
                covers = createFontCoverage(raw);
                coverage.set(font!.sha256, covers);
              } catch {
                fail("asset_missing", "invalid approved font cmap");
              }
            }
            const rendered = getText(layer as unknown as IArtworkLayer);
            if (!covers!(rendered))
              fail("unsupported_design", "approved font lacks a printable glyph");
          }
          tools.fontUrl = font!.data;
        }
      } else if (layer.type === "color") {
        const cfg = obj(p.base_color);
        delete cfg.layerToggleOn;
        if (Number(cfg.option) === 1) {
          if (Number(cfg.colorOption) !== 2 || !color(value.color))
            fail("unsupported_design", "only verified hex color choices are supported");
          tools.fill = value.color;
          if (obj(p.fixedMaterial).enabled && tools.material)
            obj(tools.material).color = value.color;
        }
        if (!color(tools.fill)) fail("unsupported_design", "invalid print fill");
      } else {
        const cfg = obj(p.individuation_image),
          mode = Number(cfg.option ?? 0);
        delete cfg.layerToggle;
        if (cfg.renderToCanvas === false) continue;
        if (uploadSource) {
          if (
            tools.flipX ||
            tools.flipY ||
            tools.clipart_reposition ||
            tools.grouped_reposition ||
            p.map ||
            p.imageText ||
            (mode === 4 && p.imageUpload)
          )
            fail("unsupported_design", "Unsupported positioned upload transform");
          if (applyUploadPlacement(layer, uploadSource, tools, p))
            chosen.push({ ...layer, tools, property: p });
          continue;
        }
        if (
          mode === 3 &&
          isNativeBuyerUploadLayer(layer) &&
          !value.uploadId &&
          !obj(p.imageUpload).requiredOn &&
          !layer.url
        )
          continue;
        if (
          mode === 3 &&
          isNativeBuyerUploadLayer(layer) &&
          !tools.flipX &&
          !tools.flipY &&
          !tools.clipart_reposition &&
          !tools.grouped_reposition
        ) {
          applyResolvedImage(layer, tools, p);
          chosen.push({ ...layer, tools, property: p });
          continue;
        }
        if (
          qualityWarnings &&
          [1, 2].includes(mode) &&
          (tools.clipart_reposition || tools.grouped_reposition) &&
          !p.imageUpload &&
          !p.map &&
          !p.imageText &&
          !layer.__uploaded_url &&
          !layer.__image_updated &&
          !tools.flipX &&
          !tools.flipY
        ) {
          // Reuse the native clipart placement verifier, not a screenshot or
          // unchecked transform. Selected asset dimensions, placement bounds,
          // and source geometry are still checked by applyResolvedImage.
          applyResolvedImage(layer, tools, p);
          qualityWarnings.add("image_transform");
          chosen.push({ ...layer, tools, property: p });
          continue;
        }
        if (experimental) {
          applyResolvedImage(layer, tools, p);
          chosen.push({ ...layer, tools, property: p });
          continue;
        }
        if (
          ![0, 1, 2].includes(mode) ||
          tools.clipart_reposition ||
          tools.grouped_reposition ||
          p.imageUpload ||
          p.map ||
          p.imageText ||
          layer.__uploaded_url ||
          layer.__image_updated ||
          tools.flipX ||
          tools.flipY
        )
          fail("unsupported_design", "unverified image crop/reposition/shared transform");
        let source = layer.url;
        let selectedResource: Data | undefined;
        if (mode === 1) {
          const c = obj(obj(p.clipart).category),
            pick = value.id ?? c.valueDefault;
          if (pick != null) {
            const selected = option(c.valueCategoryId, pick);
            if (!selected) fail("validation_failed", "unresolved clipart option");
            selectedResource = selected;
            source = selected.image_url ?? selected.image;
          } else if (obj(p.clipart).requiredOn) {
            fail("validation_failed", "required clipart option missing");
          } else if (!source) continue; // optional empty preview draws nothing
          // No selection/default: native preview retains the authored base raster.
        }
        if (mode === 2) {
          const c = obj(obj(p.clipartGroup).group),
            pick = value.id ?? c.valueDefault;
          if (pick != null) {
            const selected = resources
              .filter((r) => r.pid === c.valueCategoryId)
              .flatMap((r) => rows(r.list))
              .find((r) => r.id === pick);
            if (!selected) fail("validation_failed", "unresolved clipart group option");
            selectedResource = selected;
            source = selected.image_url ?? selected.image;
          } else if (obj(p.clipartGroup).requiredOn) {
            fail("validation_failed", "required clipart group option missing");
          } else if (!source) continue;
        }
        if (selectedResource) {
          const a = typeof source === "string" ? assets.get(source) : undefined;
          if (
            !a ||
            number(selectedResource.width) !== a.width ||
            number(selectedResource.height) !== a.height
          )
            fail(
              "unsupported_design",
              "clipart resource dimensions differ from authenticated source image",
            );
        }
        layer.url = embedImage(source, tools);
      }
      // All visibility/answers determined by shared server evaluator. Native SVG receives actual applied immutable layer values.
      chosen.push({ ...layer, tools, property: p });
    } catch (error) {
      if (error instanceof ProductionError && positiveId(id)) error.layerId = id;
      throw error;
    }
  }
  if (!chosen.length) fail("unsupported_design", "no printable visible layer");
  return chosen as unknown as IArtworkLayer[];
}

export async function preparePrintPlan(
  event: OrderPaidEvent,
  config: ProductionConfig,
): Promise<PrintPlan> {
  let artifact: PodRuntimeArtifact;
  try {
    artifact = await loadRuntimeArtifact(config.artifactRoot, event.designRevision);
  } catch {
    fail("asset_missing", "published artifact unavailable");
  }
  if (artifact!.campaignId !== event.campaignId || artifact!.podProductId !== event.podProductId)
    fail("validation_failed", "artifact product binding mismatch");
  const { selection, validation, assetsDigest } = await verifiedSelection(event, config, artifact!);
  const profileRoot = await trustedDirectory(config.profileRoot),
    rawProfile = await readJson(join(profileRoot, event.designRevision + ".json"), 100_000);
  const assets = await verifiedAssets(artifact!, config.artifactRoot);
  return materializePrintPlan(
    event,
    artifact!,
    selection,
    validation,
    rawProfile,
    assets,
    assetsDigest,
  );
}

/** Materialize only trusted server-canonical selection and verified assets.
 * Shared by the standalone signed handoff and native same-host order worker. */
export function materializePrintPlan(
  event: OrderPaidEvent,
  artifact: PodRuntimeArtifact,
  selection: RuntimeSelection,
  validation: RuntimeValidation,
  rawProfile: unknown,
  assets: Map<string, LoadedAsset>,
  assetsDigest: string,
  options: { experimentalStaticParity?: boolean; manualQualityReview?: boolean } = {},
): PrintPlan {
  const experimental = options.experimentalStaticParity === true;
  const qualityWarnings = options.manualQualityReview
    ? new Set<"source_resolution" | "image_transform" | "nested_groups" | "image_aspect">()
    : undefined;
  if (
    experimental &&
    (process.env.NODE_ENV === "production" ||
      process.env.VERCEL ||
      (process.env.NODE_ENV !== "test" && process.env.MISHOP_NATIVE_STATIC_PARITY_TEST !== "1"))
  )
    fail("unsupported_design", "experimental static print is isolated-fixture only");
  const specs = printProfile(rawProfile, event.designRevision);
  const product = artifact.campaign.products[0];
  const sku = validateRuntimeSku(artifact, selection.podSkuId);
  const selectedAreas = product.printAreas.filter(
    (area) =>
      !product.variantArtworkConnectionEnabled ||
      !area.skuIds?.length ||
      (sku !== undefined && area.skuIds.includes(sku)),
  );
  let pixels = 0;
  const regions: PrintRegionPlan[] = [];
  for (const area of selectedAreas) {
    const spec = specs.find((r) => r.printAreaId === area.id),
      design = selection.designs.find((d) => d.artworkId === area.artworkId),
      art = area.artwork;
    if (
      !spec ||
      !design ||
      !art ||
      !positiveId(area.id) ||
      !positiveId(art.width) ||
      !positiveId(art.height) ||
      art.style !== "PNG-RGB"
    )
      fail("unsupported_design", "explicit RGB print region and size required");
    const aw = art!.width,
      ah = art!.height,
      s = spec!;
    if (
      Math.abs(s.widthPx * ah - s.heightPx * aw) > Math.max(aw, ah) ||
      (area.width && area.height && Math.abs(area.width * ah - area.height * aw) > Math.max(aw, ah))
    )
      fail("unsupported_design", "print physical aspect ratio differs from artwork");
    pixels += s.widthPx * s.heightPx;
    if (pixels > MAX_JOB_PIXELS) fail("unsupported_design", "job exceeds print raster budget");
    const template = rows(art!.document.simpleTemplates ?? art!.document.templates).find(
      (t) => Number(t.tid ?? t.id) === design!.templateId,
    );
    if (!template) fail("validation_failed", "template unavailable");
    let layers: IArtworkLayer[];
    try {
      layers = materializeLayers(
        rows(template!.layers),
        rows(art!.resources),
        design!.answers,
        visibleLayerSet(validation, art!.id, design!.templateId),
        assets,
        s.widthPx / aw,
        s.heightPx / ah,
        experimental,
        qualityWarnings,
      );
    } catch (error) {
      if (error instanceof ProductionError) {
        error.artworkId = art!.id;
        error.templateId = design!.templateId;
      }
      throw error;
    }
    const artwork = {
      id: art!.id,
      name: art!.name,
      width: aw,
      high: ah,
      style: art!.style,
      type: art!.type,
      publish: true,
      status: "1",
      update: false,
      preview_image: "",
      clipart_categories: [],
      templates: [],
      plan_config: {
        type: 1,
        title: "",
        placeholder: "",
        ...(obj(art!.document.planConfig).materialLight
          ? { materialLight: lighting(obj(art!.document.planConfig).materialLight as Lighting) }
          : {}),
      },
    } as IArtwork;
    regions.push({
      ...s,
      artworkId: art!.id,
      templateId: design!.templateId,
      artwork,
      layers,
    });
  }
  if (regions.length < 1 || new Set(regions.map((r) => r.printAreaId)).size !== regions.length)
    fail("unsupported_design", "invalid print region list");
  const plan: PrintPlan = {
    v: 1,
    event,
    profileDigest: canonicalDigest(rawProfile),
    assetsDigest,
    regions,
    ...(experimental && { renderProfile: "native-static-experimental-v1" as const }),
    ...(qualityWarnings?.size ? { qualityWarnings: [...qualityWarnings] } : {}),
  };
  if (Buffer.byteLength(JSON.stringify(plan)) > MAX_PLAN_BYTES)
    fail("asset_missing", "embedded print assets exceed job budget");
  return plan;
}
