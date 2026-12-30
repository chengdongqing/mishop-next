export type CodeLanguage = "tsx" | "jsx" | "html" | "css";
const voidElements = new Set(
  "area base br col embed hr img input link meta param source track wbr".split(" "),
);
const tagName = /^[A-Za-z][\w:.-]*/;
export function tagEnd(source: string, at: number) {
  let quote = "",
    depth = 0;
  for (let i = at + 1; i < source.length; i++) {
    const c = source[i];
    if (quote) {
      if (c === "\\") {
        i++;
        continue;
      }
      if (c === quote) quote = "";
      continue;
    }
    if (c === '"' || c === "'" || c === "\x60") {
      quote = c;
      continue;
    }
    if (c === "{") depth++;
    else if (c === "}") depth = Math.max(0, depth - 1);
    else if (c === ">" && !depth) return i;
    else if (c === "<" && !depth) return -1;
  }
  return -1;
}
function looksLikeJsx(source: string, at: number) {
  // A less-than comparison or generic after an identifier is not a JSX start.
  const before = source.slice(Math.max(0, at - 100), at);
  const previous = before.trimEnd();
  return (
    !previous ||
    /[=(:,;?!&|>{\[]$/.test(previous) ||
    /\b(?:return|yield|case|throw)\s*$/.test(before)
  );
}
function context(source: string, language: CodeLanguage) {
  if (language === "html") {
    if (source.lastIndexOf("<!--") > source.lastIndexOf("-->"))
      return { blocked: true, text: true };
    let raw = "";
    for (let i = 0; i < source.length; i++) {
      if (source.startsWith("<!--", i)) {
        const end = source.indexOf("-->", i + 4);
        if (end < 0) return { blocked: true, text: true };
        i = end + 2;
        continue;
      }
      if (source[i] !== "<" || !/[A-Za-z/]/.test(source[i + 1] ?? "")) continue;
      if (
        raw &&
        !source
          .slice(i)
          .toLowerCase()
          .startsWith("</" + raw)
      )
        continue;
      const end = tagEnd(source, i);
      if (end < 0) return { blocked: true, text: true };
      const name = /^<(\/?)([A-Za-z][\w:.-]*)/.exec(source.slice(i, end + 1));
      if (name && ["style", "textarea", "title", "script"].includes(name[2].toLowerCase()))
        raw = name[1] ? "" : name[2].toLowerCase();
      i = end;
    }
    return { blocked: !!raw, text: true };
  }
  let quote = "",
    lineComment = false,
    blockComment = false;
  let depth = 0,
    expression = 0;
  for (let i = 0; i < source.length; i++) {
    const c = source[i],
      n = source[i + 1];
    if (lineComment) {
      if (c === "\n") lineComment = false;
      continue;
    }
    if (blockComment) {
      if (c === "*" && n === "/") {
        blockComment = false;
        i++;
      }
      continue;
    }
    if (quote) {
      if (c === "\\") {
        i++;
        continue;
      }
      if (c === quote) quote = "";
      continue;
    }
    const text = depth > 0 && expression === 0;
    if (
      language !== "css" &&
      c === "<" &&
      (text || looksLikeJsx(source, i)) &&
      /[A-Za-z/>]/.test(n ?? "")
    ) {
      const end = tagEnd(source, i);
      if (end >= 0) {
        const tag = source.slice(i, end + 1);
        if (tag.startsWith("</")) depth = Math.max(0, depth - 1);
        else if (!/\/\s*>$/.test(tag)) depth++;
        i = end;
        continue;
      }
    }
    if (text) {
      if (c === "{") expression = 1;
      continue;
    }
    if (c === "/" && n === "*") {
      blockComment = true;
      i++;
      continue;
    }
    if (language !== "css" && c === "/" && n === "/") {
      lineComment = true;
      i++;
      continue;
    }
    if (c === '"' || c === "'" || (language !== "css" && c === "\x60")) quote = c;
    else if (depth && c === "{") expression++;
    else if (depth && c === "}") expression = Math.max(0, expression - 1);
  }
  return { blocked: !!quote || lineComment || blockComment, text: depth > 0 && expression === 0 };
}
/** Auto-insert only a plausible, complete opening tag immediately before the new >. */
export function closingTag(
  value: string,
  caret: number,
  language: CodeLanguage,
): string | undefined {
  if (language === "css") return;
  const prefix = value.slice(0, caret);
  const start = Math.max(0, caret - 5000);
  for (
    let at = prefix.lastIndexOf("<");
    at >= start && at >= 0;
    at = prefix.lastIndexOf("<", at - 1)
  ) {
    const code = prefix.slice(at);
    if (!code.startsWith("<") || /^<[/!?]/.test(code)) return;
    const match = tagName.exec(code.slice(1));
    const fragment = code === "<";
    if (!fragment && (!match || !/^\s|^$/.test(code.slice(match[0].length + 1)))) {
      if (at === 0) break;
      continue;
    }
    const name = fragment ? "" : match![0];
    if (/\/\s*$/.test(code)) return;
    // Adding > must close the top-level tag, not a quoted value or expression.
    if (tagEnd(code + ">", 0) !== code.length) {
      if (at === 0) break;
      continue;
    }
    const before = prefix.slice(0, at);
    const state = context(before, language);
    if (state.blocked) return;
    if (language !== "html" && !state.text && !looksLikeJsx(prefix, at)) return;
    if (
      voidElements.has(name.toLowerCase()) &&
      (language === "html" || name === name.toLowerCase())
    )
      return;
    const close = "</" + name + ">";
    const after = value.slice(caret).trimStart();
    if (
      language === "html"
        ? after.toLowerCase().startsWith(close.toLowerCase())
        : after.startsWith(close)
    )
      return;
    return close;
  }
}
/** Basic delimiter pairs in code, but not inside string/comment or JSX prose. */
export function pairDelimiter(value: string, caret: number, key: string, language: CodeLanguage) {
  if (language === "html") return;
  const map: Record<string, string> = {
    "(": ")",
    "[": "]",
    "{": "}",
    '"': '"',
    "'": "'",
    "`": "`",
  };
  const close = map[key];
  if (!close || (language === "css" && key === "`")) return;
  const state = context(value.slice(0, caret), language);
  if (state.blocked || (state.text && key !== "{")) return;
  if (value[caret] === close) return;
  // A quote typed in front of an existing word could be deliberate, not a pair.
  if ((key === '"' || key === "'" || key === "`") && /[\w]/.test(value[caret] ?? "")) return;
  return close;
}

export function canIndentBracket(value: string, language: CodeLanguage) {
  const state = context(value, language);
  return !state.blocked && !state.text;
}

export function isMarkupStart(source: string, at: number, language: CodeLanguage) {
  const state = context(source.slice(0, at), language);
  return !state.blocked && (language === "html" || state.text || looksLikeJsx(source, at));
}

export function isMarkupTextContext(source: string, language: CodeLanguage) {
  const state = context(source, language);
  return !state.blocked && state.text;
}
