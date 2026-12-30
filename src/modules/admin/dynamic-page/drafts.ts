import type { DynamicPageDraft, DynamicLibrary, DynamicPageSummary } from "./contracts";
import {
  validDynamicPageId as isDynamicPageId,
  MAX_DYNAMIC_PAGE_ID,
} from "@/modules/products/presentation";
export type { DynamicPageDraft, DynamicSourceFormat } from "./contracts";
type SavedSessionDraft = DynamicPageDraft & { id: number };
type SessionLibrary = {
  drafts: SavedSessionDraft[];
  bindings: Record<string, number>;
  nextId: number;
};
const key = "mishop:dynamic-page-library:v3";
const previousKey = "mishop:dynamic-page-library:v2";
const oldPrefix = "mishop:dynamic-page-drafts:v1:";
const empty = (): SessionLibrary => ({ drafts: [], bindings: {}, nextId: 1 });
function validSource(value: unknown): value is DynamicPageDraft {
  if (!value || typeof value !== "object") return false;
  const v = value as DynamicPageDraft;
  return (
    typeof v.name === "string" &&
    !!v.name.trim() &&
    v.name.length <= 80 &&
    ["tsx", "jsx", "html"].includes(v.format) &&
    typeof v.source === "string" &&
    v.source.length <= 100000 &&
    typeof v.customCss === "string" &&
    v.customCss.length <= 100000 &&
    typeof v.tailwind === "boolean"
  );
}
function validDraft(value: unknown): value is SavedSessionDraft {
  return validSource(value) && isDynamicPageId(value.id);
}
/** Convert UUID-keyed session drafts to numeric IDs only in development fallback.
 * Preserve stored input; never expose UUIDs through the repository or URLs. */
function importOldSession(storage: Storage): SessionLibrary {
  const result = empty();
  const ids = new Map<string, number>();
  const add = (draft: unknown) => {
    if (!validSource(draft)) return;
    const legacy = (draft as { id?: unknown }).id;
    if (typeof legacy !== "string" || legacy.length > 100 || ids.has(legacy)) return;
    const assigned = result.nextId++;
    ids.set(legacy, assigned);
    const { id: _id, artifact: _artifact, revision: _revision, ...source } = draft;
    result.drafts.push({ ...source, id: assigned });
  };
  const raw = storage.getItem(previousKey);
  if (raw) {
    const previous = JSON.parse(raw);
    if (Array.isArray(previous?.drafts)) previous.drafts.forEach(add);
    for (const [product, id] of Object.entries(previous?.bindings ?? {})) {
      const mapped = typeof id === "string" ? ids.get(id) : undefined;
      if (/^\d+$/.test(product) && mapped) result.bindings[product] = mapped;
    }
  } else
    for (let i = 0; i < storage.length; i++) {
      const oldKey = storage.key(i);
      if (!oldKey?.startsWith(oldPrefix)) continue;
      const product = oldKey.slice(oldPrefix.length);
      if (!/^\d+$/.test(product)) continue;
      const previous = JSON.parse(storage.getItem(oldKey) ?? "null");
      if (!Array.isArray(previous?.drafts)) continue;
      previous.drafts.forEach(add);
      const mapped = typeof previous.selected === "string" ? ids.get(previous.selected) : undefined;
      if (mapped) result.bindings[product] = mapped;
    }
  return result;
}
function read(storage: Storage): SessionLibrary {
  try {
    const raw = storage.getItem(key);
    if (!raw) return importOldSession(storage);
    const value = JSON.parse(raw);
    const drafts: SavedSessionDraft[] = Array.isArray(value?.drafts)
      ? value.drafts.filter(validDraft)
      : [];
    const bindings = Object.fromEntries(
      Object.entries(value?.bindings ?? {}).filter(
        ([product, id]) => /^\d+$/.test(product) && drafts.some((draft) => draft.id === id),
      ),
    ) as Record<string, number>;
    const nextId = Math.max(
      1,
      ...drafts.map((draft) => draft.id + 1),
      isDynamicPageId(value?.nextId) ? value.nextId : 1,
    );
    return { drafts, bindings, nextId };
  } catch {
    return empty();
  }
}
const references = (library: SessionLibrary, id: number) =>
  Object.values(library.bindings).filter((value) => value === id).length;
function summary(library: SessionLibrary, draft: SavedSessionDraft): DynamicPageSummary {
  return {
    id: draft.id,
    name: draft.name,
    format: draft.format,
    published: false,
    references: references(library, draft.id),
  };
}
export function readSessionDynamicLibrary(storage: Storage, productId?: number): DynamicLibrary {
  const library = read(storage);
  return {
    items: library.drafts.map((draft) => summary(library, draft)),
    selected: productId === undefined ? null : (library.bindings[productId] ?? null),
  };
}
export function readSessionDynamicPage(storage: Storage, id: number) {
  if (!isDynamicPageId(id)) return;
  const library = read(storage);
  const draft = library.drafts.find((item) => item.id === id);
  return draft ? { ...draft, published: false, references: references(library, id) } : undefined;
}
export function saveSessionDynamicPage(
  storage: Storage,
  productId: number | undefined,
  draft: DynamicPageDraft,
): DynamicLibrary & { savedId: number } {
  if (!validSource(draft)) throw Error("invalid");
  const library = read(storage);
  let id = draft.id;
  if (id !== undefined) {
    if (!isDynamicPageId(id) || !library.drafts.some((item) => item.id === id))
      throw Error("conflict");
  } else {
    if (library.nextId > MAX_DYNAMIC_PAGE_ID) throw Error("limit");
    id = library.nextId++;
  }
  const { artifact: _artifact, revision: _revision, ...source } = draft;
  library.drafts = [{ ...source, id }, ...library.drafts.filter((item) => item.id !== id)];
  if (library.drafts.length > 50) throw Error("limit");
  if (productId !== undefined) library.bindings[productId] = id;
  storage.setItem(key, JSON.stringify(library));
  return { ...readSessionDynamicLibrary(storage, productId), savedId: id };
}
export function bindSessionDynamicPage(
  storage: Storage,
  productId: number,
  id: number | null,
): DynamicLibrary {
  const library = read(storage);
  if (id !== null && !library.drafts.some((item) => item.id === id)) throw Error("invalid");
  if (id !== null) library.bindings[productId] = id;
  else delete library.bindings[productId];
  storage.setItem(key, JSON.stringify(library));
  return readSessionDynamicLibrary(storage, productId);
}
export function deleteSessionDynamicPage(storage: Storage, id: number): DynamicLibrary {
  const library = read(storage);
  if (references(library, id) > 0) throw Error("referenced");
  library.drafts = library.drafts.filter((item) => item.id !== id);
  storage.setItem(key, JSON.stringify(library));
  return readSessionDynamicLibrary(storage);
}
