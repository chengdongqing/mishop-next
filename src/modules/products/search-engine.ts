/** Offline text retrieval. Product visibility, price, inventory and facets remain
 * authoritative in SQL, not duplicated in the text index. */
import { Converter } from "opencc-js";
import { pinyin } from "pinyin-pro";

const simplified = Converter({ from: "t", to: "cn" });
const segmenter = new Intl.Segmenter("zh-Hans", { granularity: "word" });
export const latin = /^[a-z]+$/;
export const han = /^\p{Script=Han}+$/u;
export const MAX_SEARCH_QUERY = 100;
export function normalizeSearch(value: string): string {
  return simplified(value.normalize("NFKC"))
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{Mark}/gu, "")
    .replace(/[أإآٱ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ـ/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}
export const compact = (value: string) => value.replace(/ /g, "");
export function words(value: string): string[] {
  return [...segmenter.segment(value)]
    .filter((segment) => segment.isWordLike)
    .map((s) => s.segment);
}

/** Exact merchant-domain aliases, not an AI guess. Never infer product
 * categories from unrelated fuzzy matches or translate stored display names. */
const synonyms = [
  ["小米", "xiaomi", "mi", "شاومي", "شياومي"],
  ["红米", "redmi", "ريدمي"],
  [
    "手机",
    "智能手机",
    "智慧型手机",
    "移动电话",
    "mobile phone",
    "smartphone",
    "cell phone",
    "phone",
    "phones",
    "smartphones",
    "mobile phones",
    "هاتف",
    "هاتف ذكي",
    "جوال",
    "موبايل",
  ],
  ["电视", "电视机", "智能电视", "tv", "television", "smart tv", "تلفزيون", "شاشة تلفزيون"],
  ["电脑", "计算机", "computer", "حاسوب", "كمبيوتر"],
  ["笔记本电脑", "笔记本", "手提电脑", "laptop", "notebook", "حاسوب محمول", "لابتوب"],
  ["平板电脑", "平板", "tablet", "تابلت", "جهاز لوحي"],
  ["耳机", "耳麦", "headphone", "headphones", "earphone", "earbuds", "headset", "سماعات", "سماعة"],
  ["手表", "智能手表", "腕表", "watch", "smartwatch", "smart watch", "ساعة ذكية", "ساعة"],
  ["手环", "智能手环", "fitness band", "smart band", "سوار ذكي"],
  ["充电器", "充电头", "电源适配器", "charger", "power adapter", "شاحن"],
  ["充电宝", "移动电源", "power bank", "portable charger", "باور بانك", "شاحن متنقل"],
  ["数据线", "充电线", "usb cable", "charging cable", "كابل شحن"],
  ["路由器", "无线路由器", "router", "wifi router", "راوتر", "موجه"],
  ["空调", "冷气机", "air conditioner", "مكيف"],
  ["冰箱", "电冰箱", "refrigerator", "fridge", "ثلاجة"],
  ["洗衣机", "washing machine", "غسالة"],
  ["电饭煲", "电饭锅", "rice cooker", "قدر الارز"],
  ["空气净化器", "air purifier", "منقي الهواء"],
  ["扫地机器人", "机器人吸尘器", "robot vacuum", "مكنسة روبوت"],
  ["吸尘器", "vacuum cleaner", "مكنسة كهربائية"],
  ["音箱", "音响", "speaker", "مكبر صوت"],
  ["显示器", "电脑屏幕", "monitor", "display monitor", "شاشة كمبيوتر"],
  ["键盘", "keyboard", "لوحة مفاتيح"],
  ["鼠标", "mouse", "فارة"],
  ["蓝牙", "bluetooth", "بلوتوث"],
  ["电动牙刷", "electric toothbrush", "فرشاة اسنان كهربائية"],
  ["手机壳", "保护壳", "phone case", "جراب هاتف"],
].map((group) => group.map(normalizeSearch));
export interface SearchDocument {
  id: number;
  name: string;
  nameAliases?: readonly string[];
  descriptionAliases?: readonly string[];
  slug?: string | null;
  description?: string | null;
  skuNames?: readonly string[];
  skuIds?: readonly number[];
  attributes?: readonly string[];
  categories?: readonly string[];
  labels?: readonly string[];
}
export type Posting = Map<number, number>;
export type RankedProduct = { id: number; score: number };
type Field = {
  text: string;
  weight: number;
  transliterate: boolean;
  fuzzy: boolean;
  name?: boolean;
};
const pinyinCache = new Map<string, string[]>();
function pinyinParts(value: string): string[] {
  const cached = pinyinCache.get(value);
  if (cached) return cached;
  const result = pinyin(value, { type: "array", toneType: "none", nonZh: "removed" }).map((part) =>
    compact(normalizeSearch(part)),
  );
  if (pinyinCache.size >= 8192) pinyinCache.clear();
  pinyinCache.set(value, result);
  return result;
}
/** Damerau edit distance <= 1, including adjacent transposition. */
export function oneEdit(a: string, b: string): boolean {
  if (a === b) return true;
  if (Math.abs(a.length - b.length) > 1) return false;
  if (a.length > b.length) [a, b] = [b, a];
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  if (a.length !== b.length) return a.slice(i) === b.slice(i + 1);
  if (a.slice(i + 1) === b.slice(i + 1)) return true;
  return a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2);
}
export function signatures(value: string) {
  const result = new Set([value]);
  for (let i = 0; i < value.length; i++) result.add(value.slice(0, i) + value.slice(i + 1));
  return result;
}
function lowerBound(sorted: readonly string[], prefix: string) {
  let lo = 0,
    hi = sorted.length;
  while (lo < hi) {
    const middle = (lo + hi) >>> 1;
    if (sorted[middle] < prefix) lo = middle + 1;
    else hi = middle;
  }
  return lo;
}
function aliasIn(text: string, alias: string, terms: ReadonlySet<string>) {
  if (/[\p{Script=Han}]/u.test(alias)) return text.includes(alias);
  if (terms.has(alias)) return true;
  return (" " + text + " ").includes(" " + alias + " ");
}
type TermSink = (term: string, score: number, fuzzy?: boolean) => void;
function addField(add: TermSink, field: Field, text: string) {
  if (!text) return;
  const tokens = words(text),
    terms = new Set(tokens);
  // Full name and compact mixed model identifiers rank ahead of expansions.
  if (field.name) add(text, 1500);
  else if (text.length <= 200) add(text, field.weight + 100, field.fuzzy);
  for (const token of tokens) add(token, field.weight, field.fuzzy);
  for (let start = 0; start < tokens.length; start++) {
    for (let end = start + 2; end <= Math.min(start + 4, tokens.length); end++) {
      add(tokens.slice(start, end).join(""), field.weight - 35);
    }
  }
  if (field.transliterate) {
    // Mixed model names (e.g. 小米 15 Ultra -> xiaomi15ultra or xm15).
    const sound = tokens.map((token) => (han.test(token) ? pinyinParts(token).join("") : token));
    const initials = tokens.map((token) =>
      han.test(token)
        ? pinyinParts(token)
            .map((v) => v[0])
            .join("")
        : token,
    );
    add(sound.join(""), Math.min(710, field.weight - 170));
    add(initials.join(""), Math.min(450, field.weight - 250));
    for (let i = 0; i < sound.length; i++)
      for (let n = 2; n <= Math.min(4, sound.length - i); n++) {
        add(sound.slice(i, i + n).join(""), Math.min(635, field.weight - 190));
        add(initials.slice(i, i + n).join(""), Math.min(430, field.weight - 260));
      }
    // Han runs: index character substrings and short contiguous pinyin/initial
    // windows even when ICU word segmentation chooses a different boundary.
    for (const run of text.match(/\p{Script=Han}+/gu) ?? []) {
      const characters = run.match(/\p{Script=Han}/gu) ?? [],
        py = pinyinParts(run);
      if (py.length !== characters.length) continue;
      add(py.join(""), Math.min(720, field.weight - 170), field.fuzzy);
      if (py.length >= 2) add(py.map((v) => v[0]).join(""), Math.min(470, field.weight - 240));
      for (let i = 0; i < characters.length; i++) {
        for (let n = 1; n <= Math.min(4, characters.length - i); n++) {
          add(characters.slice(i, i + n).join(""), field.weight - 15);
          add(
            py.slice(i, i + n).join(""),
            Math.min(640, field.weight - 190),
            n >= 2 && field.fuzzy && terms.has(characters.slice(i, i + n).join("")),
          );
          if (n >= 2)
            add(
              py
                .slice(i, i + n)
                .map((v) => v[0])
                .join(""),
              Math.min(440, field.weight - 260),
            );
        }
      }
    }
  }
  // Curated synonyms trigger only on literal source text. Brand/category
  // identity from descriptions is allowed but intentionally weak.
  for (const group of synonyms) {
    if (!group.some((alias) => aliasIn(text, alias, terms))) continue;
    for (const alias of group) {
      add(alias, Math.min(420, field.weight - 40), field.fuzzy);
      if (han.test(alias)) {
        const py = pinyinParts(alias);
        add(py.join(""), Math.min(390, field.weight - 60), true);
        if (py.length >= 2) add(py.map((v) => v[0]).join(""), Math.min(350, field.weight - 80));
      }
    }
  }
}

export function projectSearchDocument(doc: SearchDocument) {
  const terms = new Map<string, number>();
  const fuzzyWords = new Set<string>();
  const add: TermSink = (term, score, fuzzy = false) => {
    const key = compact(term);
    if (!key || key.length > 200) return;
    if (score > (terms.get(key) ?? 0)) terms.set(key, score);
    if (fuzzy && latin.test(key) && key.length >= 4 && key.length <= 32) fuzzyWords.add(key);
  };
  if (!Number.isSafeInteger(doc.id) || doc.id <= 0) return { terms, fuzzyWords };
  const fields: Field[] = [
    { text: doc.name, weight: 1000, transliterate: true, fuzzy: true, name: true },
    ...(doc.nameAliases ?? []).map((text) => ({
      text,
      weight: 1000,
      transliterate: true,
      fuzzy: true,
      name: true,
    })),
    ...(doc.slug ? [{ text: doc.slug, weight: 1100, transliterate: true, fuzzy: true }] : []),
    ...(doc.skuNames ?? []).map((text) => ({
      text,
      weight: 850,
      transliterate: true,
      fuzzy: true,
    })),
    ...(doc.categories ?? []).map((text) => ({
      text,
      weight: 700,
      transliterate: true,
      fuzzy: true,
    })),
    ...(doc.labels ?? []).map((text) => ({
      text,
      weight: 660,
      transliterate: true,
      fuzzy: true,
    })),
    ...(doc.attributes ?? []).map((text) => ({
      text,
      weight: 590,
      transliterate: true,
      fuzzy: false,
    })),
    ...[doc.description, ...(doc.descriptionAliases ?? [])]
      .filter((text): text is string => !!text)
      .map((text) => ({
        text: text.slice(0, 4096),
        weight: 220,
        transliterate: false,
        fuzzy: false,
      })),
  ];
  const seenFields = new Set<string>();
  for (const field of fields) {
    // zh-TW and zh-CN often normalize identically; repeated SKU options also
    // share terms. Skip identical weighted projections without score inflation.
    const text = normalizeSearch(field.text);
    const key = JSON.stringify([
      text,
      field.weight,
      field.transliterate,
      field.fuzzy,
      !!field.name,
    ]);
    if (seenFields.has(key)) continue;
    seenFields.add(key);
    addField(add, field, text);
  }
  add(String(doc.id), 1250);
  for (const id of doc.skuIds ?? []) add(String(id), 1300);
  return { terms, fuzzyWords };
}

/** Reference index for isolated pure tests/benchmark only; production Redis uses the same document projection. */
export class ProductSearchIndex {
  private readonly terms = new Map<string, Posting>();
  private readonly fuzzyWords = new Set<string>();
  private readonly deleted = new Map<string, Set<string>>();
  private readonly sorted: string[];
  readonly size: number;
  constructor(documents: readonly SearchDocument[]) {
    this.size = documents.length;
    for (const doc of documents) this.addDocument(doc);
    this.sorted = [...this.terms.keys()].sort();
    for (const term of this.fuzzyWords) {
      for (const signature of signatures(term)) {
        let set = this.deleted.get(signature);
        if (!set) this.deleted.set(signature, (set = new Set()));
        set.add(term);
      }
    }
  }
  private addDocument(doc: SearchDocument) {
    const { terms, fuzzyWords } = projectSearchDocument(doc);
    for (const [term, score] of terms) {
      let post = this.terms.get(term);
      if (!post) this.terms.set(term, (post = new Map()));
      post.set(doc.id, score);
    }
    for (const term of fuzzyWords) this.fuzzyWords.add(term);
  }
  private lookup(input: string, allowFuzzy: boolean, prefix: boolean): Posting {
    const key = compact(input),
      result: Posting = new Map();
    if (!key) return result;
    const collect = (term: string, scale: number, ceiling = Infinity) => {
      for (const [id, score] of this.terms.get(term) ?? []) {
        const value = Math.max(1, Math.min(ceiling, Math.floor(score * scale)));
        if (value > (result.get(id) ?? 0)) result.set(id, value);
      }
    };
    collect(key, 1);
    // Prefix expansion uses a binary search over the sorted vocabulary; no
    // scan of every document or wildcard SQL. Single letters are exact only.
    if (prefix && (key.length >= 3 || (han.test(key) && key.length >= 2))) {
      for (
        let i = lowerBound(this.sorted, key);
        i < this.sorted.length && this.sorted[i].startsWith(key);
        i++
      ) {
        const term = this.sorted[i];
        if (term !== key) collect(term, 0.77, 720);
      }
    }
    // Do not fill good results with fuzzy noise. One edit only, Latin words
    // 4–32 chars, and only vetted names/model/pinyin/category vocabulary.
    if (allowFuzzy && !result.size && latin.test(key) && key.length >= 4 && key.length <= 32) {
      const candidates = new Set<string>();
      for (const signature of signatures(key))
        for (const term of this.deleted.get(signature) ?? []) candidates.add(term);
      for (const term of candidates) if (oneEdit(key, term)) collect(term, 0.45, 270);
    }
    return result;
  }
  /** Recover unspaced brand + category pinyin (xiaomierji) only if
   * every segment is an exact indexed term on the same product. No fuzzy
   * subword matching, and a bounded maximum of three terms. */
  private compactIntersection(key: string): Posting {
    const result: Posting = new Map();
    if (!latin.test(key) || key.length < 6 || key.length > 40) return result;
    const merge = (parts: string[]) => {
      const postings = parts.map((part) => this.terms.get(part));
      if (postings.some((post) => !post)) return;
      const ordered = (postings as Posting[]).sort((a, b) => a.size - b.size);
      const [first, ...rest] = ordered;
      for (const [id, score] of first) {
        if (!rest.every((post) => post.has(id))) continue;
        const average = Math.min(
          520,
          Math.round(((score + rest.reduce((s, p) => s + p.get(id)!, 0)) / ordered.length) * 0.8),
        );
        result.set(id, Math.max(result.get(id) ?? 0, average));
      }
    };
    for (let i = 3; i <= key.length - 3; i++) {
      if (!this.terms.has(key.slice(0, i))) continue;
      merge([key.slice(0, i), key.slice(i)]);
    }
    if (!result.size)
      for (let i = 3; i <= key.length - 6; i++) {
        if (!this.terms.has(key.slice(0, i))) continue;
        for (let j = i + 3; j <= key.length - 3; j++) {
          if (this.terms.has(key.slice(i, j)))
            merge([key.slice(0, i), key.slice(i, j), key.slice(j)]);
        }
      }
    return result;
  }
  search(raw: string): RankedProduct[] {
    const normalized = normalizeSearch(raw.slice(0, MAX_SEARCH_QUERY));
    if (!normalized) return [];
    const tokens = [...new Set(words(normalized))];
    if (!tokens.length) return [];
    const full = this.lookup(normalized, true, true);
    const groups = tokens.map((token) => this.lookup(token, true, true));
    // All meaningful words must match somewhere in the same product.
    const merged: Posting = new Map();
    if (groups.every((group) => group.size)) {
      const [small, ...rest] = groups.slice().sort((a, b) => a.size - b.size);
      for (const [id, initial] of small) {
        if (rest.every((group) => group.has(id)))
          merged.set(
            id,
            Math.round(
              (initial + rest.reduce((sum, group) => sum + group.get(id)!, 0)) / groups.length,
            ),
          );
      }
    }
    if (!merged.size && !full.size && tokens.length === 1)
      for (const [id, score] of this.compactIntersection(compact(normalized)))
        merged.set(id, score);
    for (const [id, score] of full)
      merged.set(id, Math.max(merged.get(id) ?? 0, score) + (tokens.length > 1 ? 80 : 0));
    return [...merged]
      .map(([id, score]) => ({ id, score }))
      .sort((a, b) => b.score - a.score || b.id - a.id);
  }
}
