import { isMarkupStart, tagEnd, type CodeLanguage } from "./pairs";
type Edit = { from: number; to: number; replacement: string; start: number; end: number };
const htmlNames = [
  "class",
  "id",
  "style",
  "title",
  "src",
  "href",
  "alt",
  "role",
  "name",
  "type",
  "placeholder",
  "aria-label",
  "tabindex",
];
const jsxNames = [
  "className",
  "id",
  "style",
  "title",
  "src",
  "href",
  "alt",
  "role",
  "name",
  "type",
  "placeholder",
  "aria-label",
  "tabIndex",
  "htmlFor",
];
const stringJsx = new Set([
  "className",
  "id",
  "title",
  "src",
  "href",
  "alt",
  "role",
  "name",
  "type",
  "placeholder",
  "htmlFor",
  "rel",
  "target",
  "lang",
  "dir",
  "method",
  "action",
]);
function attrPrefix(value: string, caret: number, language: CodeLanguage) {
  if (language === "css") return;
  const prefix = value.slice(0, caret);
  for (
    let at = prefix.lastIndexOf("<");
    at >= 0;
    at = at === 0 ? -1 : prefix.lastIndexOf("<", at - 1)
  ) {
    const tag = /^<[A-Za-z][\w:.-]*/.exec(prefix.slice(at));
    if (!tag || !isMarkupStart(prefix, at, language)) continue;
    if (tagEnd(prefix + ">", at) !== prefix.length) continue;
    const attrs = prefix.slice(at + tag[0].length);
    const match = /(?:^|\s)([\w:-]+)$/.exec(attrs);
    if (!match || (match.index === 0 && !/^\s/.test(attrs))) return;
    const from = caret - match[1].length;
    if (
      prefix
        .slice(at + tag[0].length, from)
        .trimEnd()
        .endsWith("=")
    )
      return;
    if (/[\w:-]/.test(value[caret] ?? "")) return;
    return { name: match[1], from, to: caret };
  }
}
export function attributeSuggestions(value: string, caret: number, language: CodeLanguage) {
  const context = attrPrefix(value, caret, language);
  if (!context) return;
  const lower = context.name.toLowerCase();
  const candidates = language === "html" ? htmlNames : jsxNames;
  const className = language === "html" ? "class" : "className";
  const options =
    lower === "cls"
      ? [className]
      : candidates.filter((name) => name.toLowerCase().startsWith(lower) && name !== context.name);
  return options.length ? { ...context, options, kind: "attribute" as const } : undefined;
}
export function attributeCompletion(
  value: string,
  context: { from: number; to: number },
  name: string,
  language: CodeLanguage,
): Edit {
  const existing = /^\s*=/.test(value.slice(context.to));
  const expression = language !== "html" && ["style", "tabIndex"].includes(name);
  const suffix = existing ? "" : expression ? "={}" : '=""';
  const replacement = name + suffix;
  const caret = context.from + name.length + (existing ? 0 : 2);
  return { from: context.from, to: context.to, replacement, start: caret, end: caret };
}
/** "=" inserts matching empty quotes only for literal attribute assignments. */
export function attributeEqualsEdit(
  value: string,
  caret: number,
  language: CodeLanguage,
): Edit | undefined {
  const context = attrPrefix(value, caret, language);
  if (!context) return;
  if (language !== "html" && !stringJsx.has(context.name) && !/^aria-|^data-/.test(context.name))
    return;
  if (/^\s*["'={]/.test(value.slice(caret))) return;
  return { from: caret, to: caret, replacement: '=""', start: caret + 2, end: caret + 2 };
}
export function htmlAttributeQuotePair(
  value: string,
  caret: number,
  key: string,
  language: CodeLanguage,
) {
  if (language !== "html" || (key !== '"' && key !== "'") || value[caret] === key) return;
  const prefix = value.slice(0, caret);
  if (!/\s[\w:-]+\s*=\s*$/.test(prefix)) return;
  const at = prefix.lastIndexOf("<");
  if (
    at < 0 ||
    !isMarkupStart(prefix, at, language) ||
    !/^<[A-Za-z]/.test(prefix.slice(at)) ||
    tagEnd(prefix + ">", at) !== prefix.length
  )
    return;
  return key;
}

const commonTags =
  "div section h1 h2 h3 h4 h5 h6 p span img a button main header footer article aside nav ul ol li form label input textarea select option figure figcaption picture video source table thead tbody tr td th br hr strong em code pre canvas details summary".split(
    " ",
  );
const voidTags = new Set([
  "area",
  "base",
  "br",
  "col",
  "embed",
  "hr",
  "img",
  "input",
  "link",
  "meta",
  "param",
  "source",
  "track",
  "wbr",
]);
export function tagSuggestions(value: string, caret: number, language: CodeLanguage) {
  if (language === "css") return;
  const prefix = value.slice(0, caret);
  const match = /<([A-Za-z][\w:.-]*|)$/.exec(prefix);
  if (!match || !isMarkupStart(prefix, match.index, language) || /[\w:.-]/.test(value[caret] ?? ""))
    return;
  const name = match[1],
    options = commonTags.filter((tag) => tag.startsWith(name.toLowerCase()));
  return options.length
    ? { name, from: match.index + 1, to: caret, kind: "tag" as const, options }
    : undefined;
}
export function codeSuggestions(value: string, caret: number, language: CodeLanguage) {
  return tagSuggestions(value, caret, language) ?? attributeSuggestions(value, caret, language);
}
export function tagCompletion(
  value: string,
  context: { from: number; to: number },
  name: string,
  language: CodeLanguage,
): Edit {
  const suffix = value.slice(context.to);
  if (/^\s*\/?>/.test(suffix))
    return {
      from: context.from,
      to: context.to,
      replacement: name,
      start: context.from + name.length,
      end: context.from + name.length,
    };
  if (voidTags.has(name)) {
    const replacement = name + (language === "html" ? ">" : " />");
    const pos = context.from + name.length;
    return { from: context.from, to: context.to, replacement, start: pos, end: pos };
  }
  const close = "</" + name + ">";
  const replacement = name + ">" + (suffix.trimStart().startsWith(close) ? "" : close);
  const pos = context.from + name.length + 1;
  return { from: context.from, to: context.to, replacement, start: pos, end: pos };
}
