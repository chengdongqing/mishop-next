import { isMarkupStart, tagEnd, type CodeLanguage } from "./pairs";
export type CodeRange = { from: number; to: number };
function endQuote(text: string, at: number, max: number) {
  const quote = text[at];
  for (let i = at + 1; i < max; i++) {
    if (text[i] === "\\") {
      i++;
      continue;
    }
    if (text[i] === quote) return i;
  }
  return max;
}
function endExpression(text: string, at: number, max: number) {
  let depth = 1;
  for (let i = at + 1; i < max; i++) {
    const c = text[i];
    if (c === '"' || c === "'" || c === "`") {
      i = endQuote(text, i, max);
      continue;
    }
    if (c === "{") depth++;
    if (c === "}" && !--depth) return i;
  }
  return max;
}
/** Restrict jumps to literal markup attributes; skip dynamic expressions and comments. */
export function markupSelectorRangeAt(source: string, position: number, language: CodeLanguage) {
  if (language === "css") return;
  for (
    let at = source.lastIndexOf("<", position);
    at >= 0;
    at = at === 0 ? -1 : source.lastIndexOf("<", at - 1)
  ) {
    const name = /^<[A-Za-z][\w:.-]*/.exec(source.slice(at));
    if (!name || !isMarkupStart(source, at, language)) continue;
    const end = tagEnd(source, at);
    if (end < position || end < 0) continue;
    for (let i = at + name[0].length; i < end;) {
      const c = source[i];
      if (/\s/.test(c)) {
        i++;
        continue;
      }
      if (c === "{") {
        i = endExpression(source, i, end) + 1;
        continue;
      }
      const attr = /^[\w:.-]+/.exec(source.slice(i, end));
      if (!attr) {
        i++;
        continue;
      }
      i += attr[0].length;
      while (i < end && /\s/.test(source[i])) i++;
      if (source[i] !== "=") continue;
      i++;
      while (i < end && /\s/.test(source[i])) i++;
      let expressionEnd: number | undefined;
      if (source[i] === "{") {
        expressionEnd = endExpression(source, i, end);
        // Only static JSX string expressions are safe ID references.
        const literal = /^\s*(["'])([^"'\\]*)\1\s*$/.exec(source.slice(i + 1, expressionEnd));
        if (language === "html" || attr[0] !== "id" || !literal) {
          i = expressionEnd + 1;
          continue;
        }
        i += 1 + literal[0].indexOf(literal[1]);
      }
      const quote = source[i];
      if (quote !== "'" && quote !== '"') {
        while (i < end && !/\s/.test(source[i])) i++;
        continue;
      }
      const finish = endQuote(source, i, end);
      if (
        (attr[0] === "id" ||
          attr[0] === "class" ||
          (language !== "html" && attr[0] === "className")) &&
        position > i &&
        position <= finish
      ) {
        const kind: SelectorKind = attr[0] === "id" ? "id" : "class";
        const literal = source.slice(i + 1, finish);
        if (kind === "id" && (!literal || /[\s\\]/.test(literal))) return;
        const relative = position - i - 1;
        for (const match of source.slice(i + 1, finish).matchAll(/\S+/g))
          if (relative >= match.index && relative < match.index + match[0].length)
            return {
              kind,
              name: match[0],
              from: i + 1 + match.index,
              to: i + 1 + match.index + match[0].length,
            };
      }
      i = (expressionEnd ?? finish) + 1;
    }
    return;
  }
}
export function classLiteralRangeAt(source: string, position: number, language: CodeLanguage) {
  const hit = markupSelectorRangeAt(source, position, language);
  return hit?.kind === "class" ? { name: hit.name, from: hit.from, to: hit.to } : undefined;
}
export function classLiteralAt(source: string, position: number, language: CodeLanguage) {
  return classLiteralRangeAt(source, position, language)?.name;
}
function cssIdentifier(css: string, start: number, end: number) {
  let result = "";
  let i = start;
  while (i < end) {
    const c = css[i];
    if (c === "\\") {
      const escaped = css.slice(i + 1, end).match(/^([0-9a-f]{1,6})(?:\r\n|[\t\n\r\f ])?/i);
      if (escaped) {
        const code = parseInt(escaped[1], 16);
        result +=
          !code || code > 0x10ffff || (code >= 0xd800 && code <= 0xdfff)
            ? "\ufffd"
            : String.fromCodePoint(code);
        i += 1 + escaped[0].length;
        continue;
      }
      if (i + 1 >= end || /[\n\r\f]/.test(css[i + 1])) break;
      result += css[i + 1];
      i += 2;
      continue;
    }
    if (!/[-_a-z0-9\u0080-\uffff]/i.test(c)) break;
    result += c;
    i++;
  }
  return { result, end: i };
}
export type ClassLink = CodeRange & { name: string };
export type SelectorKind = "class" | "id";
export type SelectorLink = ClassLink & { kind: SelectorKind };
type CssRule = CodeRange & { selector: string };
function selectorMatch(
  css: string,
  start: number,
  end: number,
  contexts: string[],
  accept: (link: SelectorLink, rule: CssRule) => boolean,
): SelectorLink | undefined {
  const prelude = css
    .slice(start, end)
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .trimStart();
  if (prelude.startsWith("@") || /^--[\w-]+\s*:/.test(prelude)) return;
  const rule = {
    from: start,
    to: end,
    selector: [...contexts, prelude.trim()].filter(Boolean).join(" › "),
  };
  let attrDepth = 0;
  for (let i = start; i < end; i++) {
    const c = css[i];
    if (c === "/" && css[i + 1] === "*") {
      const finish = css.indexOf("*/", i + 2);
      if (finish < 0) return;
      i = finish + 1;
      continue;
    }
    if (c === "'" || c === '"') {
      i = endQuote(css, i, end);
      continue;
    }
    if (c === "\\") {
      const escaped = cssIdentifier(css, i, end);
      i = Math.max(i, escaped.end - 1);
      continue;
    }
    if (c === "[") attrDepth++;
    if (c === "]") attrDepth = Math.max(0, attrDepth - 1);
    if ((c !== "." && c !== "#") || attrDepth) continue;
    const token = cssIdentifier(css, i + 1, end);
    const link: SelectorLink = {
      kind: c === "#" ? "id" : "class",
      name: token.result,
      from: i,
      to: token.end,
    };
    if (token.result && accept(link, rule)) return link;
    i = Math.max(i, token.end - 1);
  }
}
/** Only inspect CSS rule selectors, not declarations, comments or strings. */
function visitCssSelectors(css: string, accept: (link: SelectorLink, rule: CssRule) => boolean) {
  let start = 0,
    paren = 0,
    bracket = 0;
  const contexts: string[] = [];
  for (let i = 0; i < css.length; i++) {
    const c = css[i];
    if (c === "/" && css[i + 1] === "*") {
      const finish = css.indexOf("*/", i + 2);
      if (finish < 0) return;
      i = finish + 1;
      continue;
    }
    if (c === "'" || c === '"') {
      i = endQuote(css, i, css.length);
      continue;
    }
    if (c === "\\") {
      i++;
      continue;
    }
    if (c === "(") paren++;
    if (c === ")") paren = Math.max(0, paren - 1);
    if (c === "[") bracket++;
    if (c === "]") bracket = Math.max(0, bracket - 1);
    if (paren || bracket) continue;
    if (c === "{") {
      const result = selectorMatch(css, start, i, contexts, accept);
      if (result) return result;
      contexts.push(
        css
          .slice(start, i)
          .replace(/\/\*[\s\S]*?\*\//g, "")
          .trim(),
      );
      start = i + 1;
    } else if (c === "}" || c === ";") {
      if (c === "}") contexts.pop();
      start = i + 1;
    }
  }
}
export function findCssClass(css: string, name: string): CodeRange | undefined {
  if (!name) return;
  const match = visitCssSelectors(css, (link) => link.kind === "class" && link.name === name);
  return match ? { from: match.from, to: match.to } : undefined;
}
export type CssTarget = CodeRange & { selector: string };
export function findCssSelectorTargets(css: string, name: string, kind: SelectorKind): CssTarget[] {
  if (!name) return [];
  const result: CssTarget[] = [];
  const seen = new Set<number>();
  visitCssSelectors(css, (link, rule) => {
    if (link.kind === kind && link.name === name && !seen.has(rule.from)) {
      seen.add(rule.from);
      result.push({ from: link.from, to: link.to, selector: rule.selector });
    }
    return false;
  });
  return result;
}
export function findCssClassTargets(css: string, name: string): CssTarget[] {
  return findCssSelectorTargets(css, name, "class");
}
export function cssClassRangeAt(css: string, position: number): ClassLink | undefined {
  const hit = visitCssSelectors(
    css,
    (link) => link.kind === "class" && position >= link.from && position < link.to,
  );
  return hit && { name: hit.name, from: hit.from, to: hit.to };
}
export function codeSelectorRangeAt(
  value: string,
  position: number,
  language: CodeLanguage,
): SelectorLink | undefined {
  return language === "css"
    ? visitCssSelectors(value, (link) => position >= link.from && position < link.to)
    : markupSelectorRangeAt(value, position, language);
}
export function codeClassRangeAt(
  value: string,
  position: number,
  language: CodeLanguage,
): ClassLink | undefined {
  return language === "css"
    ? cssClassRangeAt(value, position)
    : classLiteralRangeAt(value, position, language);
}
/** Exact references only. Pre-filter whole lexical tokens and validate with
 * the same safe literal-attribute recognizer used by source-to-CSS jumps. */
export function findMarkupReferences(
  source: string,
  name: string,
  language: CodeLanguage,
  kind: SelectorKind,
): CodeRange[] {
  if (!name || language === "css") return [];
  const matches: CodeRange[] = [];
  for (let at = source.indexOf(name); at >= 0; at = source.indexOf(name, at + name.length)) {
    const before = source[at - 1] ?? "",
      after = source[at + name.length] ?? "";
    if (!/[\s"']/.test(before) || !/[\s"']/.test(after)) continue;
    const link = markupSelectorRangeAt(source, at, language);
    if (link?.kind === kind && link.name === name && link.from === at)
      matches.push({ from: link.from, to: link.to });
  }
  return matches;
}
export function findClassReferences(
  source: string,
  name: string,
  language: CodeLanguage,
): CodeRange[] {
  return findMarkupReferences(source, name, language, "class");
}
export function referenceLocation(source: string, range: CodeRange) {
  const before = source.slice(0, range.from);
  const line = before.split("\n").length;
  const lineStart = before.lastIndexOf("\n") + 1;
  const lineEnd = source.indexOf("\n", range.to);
  const start = Math.max(lineStart, range.from - 45),
    end = Math.min(lineEnd < 0 ? source.length : lineEnd, range.to + 55);
  return {
    line,
    column: range.from - lineStart + 1,
    snippet:
      (start > lineStart ? "…" : "") +
      source.slice(start, end).trim() +
      (lineEnd >= 0 && end < lineEnd ? "…" : ""),
  };
}
