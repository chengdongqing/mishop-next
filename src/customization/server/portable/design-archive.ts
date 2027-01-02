import "server-only";
import { z } from "zod";
import { domain, domainCollections, DomainError, resourcePool, rows } from "@pod/server/domain";
import type { Row, State } from "@pod/server/seed";
import { registerImportedFonts } from "../imports/font-library-registration";
import { resourceContent as content, resourceSignature } from "../imports/resource-content";
import { accessState, type StateMedia } from "@pod/server/store";
import { canonicalRuntimeJson, collectRuntimeAssets } from "./runtime-artifact";
import { designAssetLocation, designAssetMime, readBuiltinDesignAsset } from "./design-assets";
import {
  designDigest,
  maxDesignArchiveBytes,
  maxDesignAssetBytes,
  readDesignZip,
  writeDesignZip,
} from "./design-zip";

const artworkTable = "custom_template";
const optionTable = "custom_resource_relation";
const fontTable = "custom_font";
const categoryTables = domainCollections(artworkTable).filter(
  (name) => ![artworkTable, "custom_activity", optionTable].includes(name),
);
const collections = [artworkTable, optionTable, fontTable, "media", ...categoryTables];
const id = z.number().int().positive().max(4_294_967_295);
const json = z.record(z.string(), z.unknown());
const fields = [
  "name",
  "width",
  "high",
  "type",
  "style",
  "templates",
  "simple_templates",
  "plan_config",
  "img_pool",
  "preview_image",
  "thumb_image",
  "preview_image_url",
  "thumb_image_url",
] as const;
const manifestSchema = z.strictObject({
  version: z.literal(1),
  kind: z.literal("mishop.design-archive"),
  design: json,
  categories: z.array(z.strictObject({ collection: z.enum(categoryTables), row: json })).max(1500),
  options: z.array(json).max(5000),
  fonts: z.array(json).max(512),
  assets: z
    .array(
      z.strictObject({
        ref: z.string().max(512),
        sha256: z.string().regex(/^[a-f0-9]{64}$/),
        mime: z.string().min(1).max(128),
        bytes: z.number().int().positive().max(maxDesignAssetBytes),
      }),
    )
    .max(1500),
});
type Manifest = z.infer<typeof manifestSchema>;
type ResourceCategory = Manifest["categories"][number];
function fail(message: string): never {
  throw new DomainError(message);
}

function stable(value: unknown) {
  try {
    return canonicalRuntimeJson(value);
  } catch {
    return fail("设计配置不是受支持的 JSON");
  }
}

function projectDesign(row: Row) {
  return Object.fromEntries(
    fields.filter((key) => row[key] !== undefined).map((key) => [key, row[key]]),
  );
}

function mapTree(
  value: unknown,
  visit: (value: unknown, key: string, parent: string, row?: Record<string, unknown>) => unknown,
  key = "",
  parent = "",
): unknown {
  if (Array.isArray(value)) return value.map((part) => mapTree(part, visit, key, parent));
  if (value && typeof value === "object") {
    const row = json.parse(value);
    const mapped = Object.fromEntries(
      Object.entries(row).map(([child, item]) => [
        child,
        item && typeof item === "object"
          ? mapTree(item, visit, child, key)
          : visit(item, child, key, row),
      ]),
    );
    return visit(mapped, key, parent);
  }
  return visit(value, key, parent);
}

function references(graph: unknown) {
  try {
    const refs = new Set(collectRuntimeAssets(graph));
    mapTree(graph, (value, key) => {
      if (
        typeof value === "string" &&
        value &&
        (/^\/(?:api\/|pod-)/.test(value) ||
          [
            "__fontUrl",
            "thumbnail_url",
            "preview_image",
            "thumb_image_url",
            "preview_image_url",
            "thumbnail",
            "album",
            "albumThumbnail",
            "preview_url",
          ].includes(key))
      ) {
        designAssetLocation(value);
        refs.add(value);
      }
      return value;
    });
    return refs;
  } catch {
    return fail("设计含缺失、外部或不支持的资源地址");
  }
}

function selectedResources(state: State, design: Row) {
  const categories = new Map<number, ResourceCategory>();
  const catalog = new Map(
    categoryTables.flatMap((collection) =>
      rows(state, collection).map((row) => [Number(row.id), { collection, row }] as const),
    ),
  );
  for (const row of resourcePool(state, {
    ...design,
    templates: [...(design.templates ?? []), ...(design.simple_templates ?? [])],
  })) {
    let current: ResourceCategory | undefined = catalog.get(Number(row.id));
    if (!current) fail("设计引用了未迁移的旧资源分类");
    while (current && !categories.has(Number(current.row.id))) {
      categories.set(Number(current.row.id), current);
      const parent = Number(current.row.pid || 0);
      if (!parent) break;
      current = catalog.get(parent);
      if (!current) fail("资源分类缺少上级");
    }
  }
  const options = rows(state, optionTable).filter((row) => categories.has(Number(row.relation_id)));
  const usedFonts = new Set<number>();
  mapTree(design, (node, key) => {
    if (key === "fontFamilyDiyID" && typeof node === "number" && node > 0) usedFonts.add(node);
    return node;
  });
  const fonts = rows(state, fontTable).filter((row) => usedFonts.has(Number(row.id)));
  if (fonts.length !== usedFonts.size) fail("设计引用了缺失的自定义字体");
  return { categories: [...categories.values()], options, fonts };
}

async function readAsset(media: StateMedia, ref: string, budget: number) {
  const location = designAssetLocation(ref);
  const max = Math.min(maxDesignAssetBytes, budget);
  const asset =
    location.kind === "builtin"
      ? { bytes: await readBuiltinDesignAsset(ref, max), mime: undefined }
      : await media.get(location.storageKey, max);
  if (!asset?.bytes.length) return fail("设计资源缺失或大小超限");
  const mime = designAssetMime(Buffer.from(asset.bytes), location.kind, ref);
  if (!mime || (asset.mime && asset.mime !== mime)) fail("设计资源格式无效");
  return { bytes: asset.bytes, mime };
}

export async function exportDesignArchive(artworkId: number) {
  return (await exportDesignArchiveDownload(artworkId)).bytes;
}

/** Keep the name from the exact same saved design snapshot as the ZIP. */
export async function exportDesignArchiveDownload(artworkId: number) {
  const { manifest, entries } = await accessState(
    false,
    async (state, media) => {
      const row = rows(state, artworkTable).find((entry) => entry.id === artworkId);
      if (!row) return fail("记录不存在");
      const graph = { design: projectDesign(row), ...selectedResources(state, row) };
      stable(graph);
      const entries = new Map<string, Uint8Array>();
      const assets: Manifest["assets"] = [];
      let total = 0;
      const privateKeys = new Set(
        rows(state, "media")
          .filter((item) => item.upload_scope === "storefront")
          .map((item) => item.key),
      );
      for (const ref of [...references(graph)].sort()) {
        const source = designAssetLocation(ref);
        if (source.kind === "media" && privateKeys.has(source.storageKey))
          fail("设计包含不可导出的买家资源");
        const { bytes, mime } = await readAsset(media, ref, maxDesignArchiveBytes - total);
        const sha256 = designDigest(bytes);
        const path = "assets/" + sha256;
        if (!entries.has(path)) {
          entries.set(path, bytes);
          total += bytes.length;
        }
        assets.push({ ref, sha256, mime, bytes: bytes.length });
      }
      return {
        manifest: manifestSchema.parse({
          kind: "mishop.design-archive",
          version: 1,
          ...graph,
          assets,
        }),
        entries,
      };
    },
    collections,
  );
  return { name: manifest.design.name, bytes: writeDesignZip(stable(manifest), entries) };
}

const categoryKeys = new Set([
  "valueCategoryId",
  "styleCategoryId",
  "clipartCategoryId",
  "fontCategory",
  "valueDefaultGroup",
  "fontFamilyDiyID",
]);
const categoryContainers = new Set([
  "category",
  "materialSelectCategory",
  "fontSelectCategory",
  "colorSelectCategory",
  "multicolorSelectCategory",
]);
const optionKeys = new Set(["valueDefault", "selectID"]);

function remapDesign(design: Row, mapping: ReadonlyMap<number, number>) {
  return json.parse(
    mapTree(design, (value, key, parent, row) => {
      if (key === "grouped_reposition" && value && typeof value === "object") {
        return Object.fromEntries(
          Object.entries(value).map(([group, rect]) => [
            mapping.get(Number(group)) ?? fail("分组定位引用的资源分类不存在"),
            rect,
          ]),
        );
      }
      if (typeof value !== "number" || value <= 0) return value;
      if (
        categoryKeys.has(key) ||
        optionKeys.has(key) ||
        (key === "value" && categoryContainers.has(parent) && !row?.valueCategoryId)
      )
        return mapping.get(value) ?? fail("设计引用了包中不存在的资源编号");
      if (
        key === "valueTargetIds" ||
        key === "desired_value" ||
        (key === "id" && parent === "value" && row && "price" in row)
      )
        return mapping.get(value) ?? value;
      return value;
    }),
  );
}

function importResources(
  state: State,
  categories: ResourceCategory[],
  options: Row[],
  fonts: Row[],
) {
  const mapping = new Map<number, number>();
  const queue = [...categories];
  const categoryIds = new Set(categories.map(({ row }) => id.parse(row.id)));
  const allIds = [
    ...categoryIds,
    ...options.map((row) => id.parse(row.id)),
    ...fonts.map((row) => id.parse(row.id)),
  ];
  if (
    categoryIds.size !== categories.length ||
    new Set(allIds).size !== allIds.length ||
    options.some((row) => !categoryIds.has(Number(row.relation_id)))
  )
    fail("资源分类或选项标识无效");
  const byCategory = Map.groupBy(options, (row) => Number(row.relation_id));
  const targetOptions = Map.groupBy(rows(state, optionTable), (row) => Number(row.relation_id));
  while (queue.length) {
    const index = queue.findIndex(({ row }) => !Number(row.pid) || mapping.has(Number(row.pid)));
    if (index < 0) fail("资源分类层级无效");
    const { collection, row } = queue.splice(index, 1)[0];
    const parent = mapping.get(Number(row.pid)) ?? 0;
    const children = byCategory.get(Number(row.id)) ?? [];
    const childSignatures = children.map((item) => resourceSignature(item));
    const orderedSignatures = [...childSignatures].sort();
    const candidates = rows(state, collection);
    const categorySignature = resourceSignature(row, true);
    const existing = candidates.find((candidate) => {
      if (
        Number(candidate.pid || 0) !== parent ||
        resourceSignature(candidate, true) !== categorySignature
      )
        return false;
      const signatures = (targetOptions.get(Number(candidate.id)) ?? []).map((item) =>
        resourceSignature(item),
      );
      return (
        signatures.length === childSignatures.length &&
        signatures.sort().every((sig, i) => sig === orderedSignatures[i])
      );
    });
    if (existing) {
      mapping.set(Number(row.id), Number(existing.id));
      const available = [...(targetOptions.get(Number(existing.id)) ?? [])];
      children.forEach((child, i) => {
        const found = available.findIndex((item) => resourceSignature(item) === childSignatures[i]);
        mapping.set(Number(child.id), Number(available.splice(found, 1)[0].id));
      });
    } else {
      const categoryId = state.nextId++;
      candidates.push({ ...content(row), id: categoryId, pid: parent });
      mapping.set(Number(row.id), categoryId);
      for (const child of children) {
        const optionId = state.nextId++;
        rows(state, optionTable).push({ ...content(child), id: optionId, relation_id: categoryId });
        mapping.set(Number(child.id), optionId);
      }
    }
  }
  const targetFonts = rows(state, fontTable);
  for (const font of fonts) {
    const signature = stable(content(font));
    const existing = targetFonts.find((candidate) => stable(content(candidate)) === signature);
    if (existing) mapping.set(Number(font.id), Number(existing.id));
    else {
      const fontId = state.nextId++;
      targetFonts.push({ ...content(font), id: fontId });
      mapping.set(Number(font.id), fontId);
    }
  }
  return mapping;
}

export async function importDesignArchive(input: Uint8Array) {
  const archive = readDesignZip(input);
  let raw: unknown;
  try {
    raw = JSON.parse(archive.manifest);
  } catch {
    return fail("设计清单格式无效");
  }
  stable(raw);
  const parsed = manifestSchema.safeParse(raw);
  if (!parsed.success) return fail("设计清单版本或结构不受支持");
  const { design, categories, options, fonts, assets } = parsed.data;
  delete design.category_id;
  delete design.categoryId;
  const graph = { design: projectDesign(design), categories, options, fonts };
  const expected = references(graph);
  const urls = new Map<string, string>();
  const binaryRefs = new Map<string, string>();
  const save = new Map<string, { mime: string; bytes: Buffer }>();
  const paths = new Set<string>();
  for (const asset of assets) {
    const path = "assets/" + asset.sha256;
    const file = archive.assets.get(path);
    if (
      !expected.delete(asset.ref) ||
      !file ||
      file.length !== asset.bytes ||
      designDigest(file) !== asset.sha256
    )
      fail("设计资源清单或内容校验失败");
    const bytes = Buffer.from(file);
    const location = designAssetLocation(asset.ref);
    if (designAssetMime(bytes, location.kind, asset.ref) !== asset.mime) fail("设计资源格式不匹配");
    paths.add(path);
    if (location.kind === "builtin" && asset.mime === "image/svg+xml") {
      const trusted = await readBuiltinDesignAsset(asset.ref, maxDesignAssetBytes);
      if (designDigest(trusted) !== asset.sha256) fail("受信内置矢量资源版本不一致");
      urls.set(asset.ref, asset.ref);
    } else {
      save.set(asset.sha256, { mime: asset.mime, bytes });
      binaryRefs.set(asset.ref, asset.sha256);
    }
  }
  if (expected.size || paths.size !== archive.assets.size) fail("设计包资源不完整或存在多余内容");
  const replaceAssets = (value: unknown) =>
    mapTree(value, (node) => (typeof node === "string" ? (urls.get(node) ?? node) : node));
  return accessState(
    true,
    async (state, media) => {
      // Every intentional import creates a new editable design. Resources and
      // media are still matched by content inside the same transaction.
      const privateKeys = new Set(
        rows(state, "media")
          .filter((item) => item.upload_scope === "storefront")
          .map((item) => item.key),
      );
      const keys = new Map<string, string>();
      for (const match of await media.match(
        [...save].map(([sha256, asset]) => ({
          sha256,
          mime: asset.mime,
          bytes: asset.bytes.length,
        })),
      )) {
        if (!privateKeys.has(match.media_key) && !keys.has(match.sha256))
          keys.set(match.sha256, match.media_key);
      }
      for (const [key, asset] of save) {
        if (keys.has(key)) continue;
        const stored = await media.get(key, maxDesignAssetBytes);
        if (stored) fail("资源编号与现有内容冲突");
        await media.put(key, asset.mime, asset.bytes);
        keys.set(key, key);
      }
      for (const [ref, sha256] of binaryRefs)
        urls.set(ref, "/api/customization/media/" + keys.get(sha256));
      const rewritten = z
        .object({
          categories: manifestSchema.shape.categories,
          options: manifestSchema.shape.options,
          fonts: manifestSchema.shape.fonts,
          design: json,
        })
        .parse(replaceAssets(graph));
      const mapping = importResources(
        state,
        rewritten.categories,
        rewritten.options,
        rewritten.fonts,
      );
      const names = new Set(rows(state, artworkTable).map((entry) => entry.name));
      const baseName =
        typeof rewritten.design.name === "string" ? rewritten.design.name.trim().slice(0, 200) : "";
      let name = baseName;
      for (let n = 2; names.has(name); n++) {
        const suffix = " (" + n + ")";
        name = baseName.slice(0, 200 - suffix.length) + suffix;
      }
      const row = json.parse(
        domain(
          state,
          artworkTable,
          "create",
          {
            ...remapDesign(rewritten.design, mapping),
            name,
            status: "0",
            publish: false,
          },
          true,
        ),
      );
      // Archive asset contents have already passed designAssetMime. Register
      // category-only fonts even if the archive did not reference a library ID.
      const verifiedFonts = new Set(
        [...save.entries()]
          .filter(([, asset]) =>
            ["font/woff2", "font/woff", "font/otf", "font/ttf"].includes(asset.mime),
          )
          .map(([sha]) => "/api/customization/media/" + keys.get(sha)),
      );
      registerImportedFonts(
        state,
        rewritten.categories
          .filter(({ collection }) => collection === "custom_font_category")
          .map(({ row }) => mapping.get(Number(row.id))!)
          .filter(Number.isSafeInteger),
        [id.parse(row.id)],
        verifiedFonts,
      );
      return { id: id.parse(row.id), status: "imported" as const };
    },
    collections,
  );
}
