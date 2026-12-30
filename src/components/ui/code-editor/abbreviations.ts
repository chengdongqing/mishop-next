import { isMarkupTextContext, isMarkupStart, type CodeLanguage } from "./pairs";
const tags = new Set(
  "a article aside audio b blockquote br button canvas caption code col colgroup dd details dialog div dl dt em fieldset figcaption figure footer form h1 h2 h3 h4 h5 h6 header hr i img input label legend li main mark nav ol option p picture pre section select small source span strong summary table tbody td textarea th thead tr track ul video wbr".split(
    " ",
  ),
);
const voidTags = new Set("br col hr img input source track wbr".split(" "));
/** Expand only a standalone known tag in markup context; never arbitrary
 * identifiers, expressions, or a dynamic abbreviation inside JS/CSS. */
export function expandTagAbbreviation(value: string, caret: number, language: CodeLanguage) {
  if (language === "css") return;
  const lineStart = caret === 0 ? 0 : value.lastIndexOf("\n", caret - 1) + 1;
  const line = value.slice(lineStart, caret);
  const match = /^(\s*)([a-z][\w-]*)$/.exec(line);
  if (!match || !tags.has(match[2])) return;
  if (value[caret] && value[caret] !== "\n" && !/^\s*<\//.test(value.slice(caret))) return;
  const from = lineStart + match[1].length,
    name = match[2];
  const before = value.slice(0, from);
  if (language === "html") {
    if (!isMarkupStart(value, from, language)) return;
  } else {
    const markup = isMarkupTextContext(before, language);
    const root = before.trim() === "" || /\breturn\s*\(\s*$/.test(before);
    if (!markup && !root) return;
  }
  const replacement = voidTags.has(name)
    ? language === "html"
      ? "<" + name + ">"
      : "<" + name + " />"
    : "<" + name + "></" + name + ">";
  const cursor = from + (voidTags.has(name) ? replacement.length : name.length + 2);
  return { from, to: caret, replacement, start: cursor, end: cursor };
}
