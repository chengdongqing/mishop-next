import { canIndentBracket, closingTag, type CodeLanguage } from "./pairs";
const lineStart = (text: string, position: number) =>
  position === 0 ? 0 : text.lastIndexOf("\n", position - 1) + 1;
const lineIndent = (text: string, position: number) =>
  /^[ \t]*/.exec(text.slice(lineStart(text, position)))?.[0] ?? "";
function closingIndent(text: string, line: string, start: number, language: CodeLanguage) {
  const tag = /^<\/([\w:.-]*)>\s*$/.exec(line.trim());
  if (tag && language !== "css") {
    const target = language === "html" ? tag[1].toLowerCase() : tag[1];
    let depth = 1;
    const tags = [
      ...text.slice(0, start).matchAll(/<(\/?)([A-Za-z][\w:.-]*|)(?:\s[^<>]*)?(\/?)>/g),
    ];
    for (let i = tags.length - 1; i >= 0; i--) {
      const match = tags[i],
        name = language === "html" ? match[2].toLowerCase() : match[2];
      if (name !== target || match[3] === "/") continue;
      if (match[1] === "/") depth++;
      else if (--depth === 0) return lineIndent(text, match.index);
    }
  }
  const close = /^[}\])][,;]?\s*$/.exec(line.trim());
  if (close && language !== "html") {
    const closer = close[0].trim()[0];
    const opener: Record<string, string> = { "}": "{", "]": "[", ")": "(" };
    let depth = 1,
      quote = "",
      lineComment = false,
      blockComment = false;
    const positions: number[] = [];
    for (let i = 0; i < start; i++) {
      const c = text[i],
        n = text[i + 1];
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
      if (c === '"' || c === "'" || c === "\x60") {
        quote = c;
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
      if (c === opener[closer] || c === closer) positions.push(i);
    }
    for (let i = positions.length - 1; i >= 0; i--) {
      const position = positions[i];
      if (text[position] === closer) depth++;
      else if (--depth === 0) return lineIndent(text, position);
    }
  }
}
export function newlineCode(value: string, start: number, end: number, language: CodeLanguage) {
  const baseStart = lineStart(value, start);
  const prefix = value.slice(baseStart, start);
  const before = prefix.trimEnd();
  const trimmedPosition = baseStart + before.length;
  const indent = closingIndent(value, before, baseStart, language) ?? lineIndent(value, start);
  const bracket =
    language !== "html" && canIndentBracket(value.slice(0, trimmedPosition), language)
      ? ({ "(": ")", "[": "]", "{": "}" } as Record<string, string>)[before.at(-1) ?? ""]
      : undefined;
  const tag = before.endsWith(">")
    ? closingTag(value.slice(0, trimmedPosition - 1), trimmedPosition - 1, language)
    : undefined;
  const close = tag ?? bracket;
  const inner = indent + (close ? "  " : "");
  const after = value.slice(end);
  const whitespace = /^[ \t]*/.exec(after)?.[0] ?? "";
  const paired =
    !!close &&
    (language === "html"
      ? after.slice(whitespace.length).toLowerCase().startsWith(close.toLowerCase())
      : after.slice(whitespace.length).startsWith(close));
  const replacement = "\n" + inner + (paired ? "\n" + indent : "");
  return {
    from: start,
    to: paired ? end + whitespace.length : end,
    replacement,
    start: start + 1 + inner.length,
    end: start + 1 + inner.length,
  };
}
