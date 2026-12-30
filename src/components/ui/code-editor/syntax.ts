import type { CodeLanguage } from "./pairs";
import type { CodeRange } from "./class-links";
const grammar =
  /<!--[\s\S]*?(?:-->|$)|\/\*[\s\S]*?(?:\*\/|$)|\/\/[^\n]*|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`|<\/?[\w:-]+|\b(?:export|default|function|return|const|let|var|import|from|if|else|for|while|async|await|new|true|false|null|undefined|type|interface|extends|class)\b|\b\d+(?:\.\d+)?\b|[\w-]+(?=\s*=)|[\w-]+(?=\s*:)/g;
function classify(text: string, language: CodeLanguage) {
  if (/^(?:<!--|\/\*|\/\/)/.test(text)) return "comment";
  if (/^["'`]/.test(text)) return "string";
  if (text.startsWith("<")) return "tag";
  if (/^\d/.test(text)) return "number";
  if (
    language === "css" ||
    language === "html" ||
    (/^[\w-]+$/.test(text) &&
      !/^(export|default|function|return|const|let|var|import|from|if|else|for|while|async|await|new|true|false|null|undefined|type|interface|extends|class)$/.test(
        text,
      ))
  )
    return "attribute";
  return "keyword";
}
export type CodeAppearance = "light" | "dark";
export const codePalettes = {
  light: {
    background: "#ffffff",
    text: "#24292f",
    selection: "#c9def8",
    comment: "#52616f",
    string: "#087843",
    tag: "#075da8",
    keyword: "#7b2cbf",
    number: "#a14400",
    attribute: "#855500",
    link: "#075da8",
    linkBackground: "#dbeafe",
  },
  dark: {
    background: "#181b20",
    text: "#e2e8f0",
    selection: "#344d72",
    comment: "#9aa9bc",
    string: "#a3d9a5",
    tag: "#8dd8ff",
    keyword: "#cf9df2",
    number: "#ffad8c",
    attribute: "#f6ca83",
    link: "#93c5fd",
    linkBackground: "#284666",
  },
};

type SyntaxPiece = { text: string; kind?: string };
export function syntaxPieces(value: string, language: CodeLanguage): SyntaxPiece[] {
  const pieces: SyntaxPiece[] = [];
  let end = 0;
  for (const match of value.matchAll(grammar)) {
    if (match.index > end) pieces.push({ text: value.slice(end, match.index) });
    pieces.push({ text: match[0], kind: classify(match[0], language) });
    end = match.index + match[0].length;
  }
  pieces.push({ text: value.slice(end) + "\n" });
  return pieces;
}
export function markLinkRange(pieces: SyntaxPiece[], link?: CodeRange) {
  if (!link) return pieces.map((item) => ({ ...item, link: false }));
  const result: (SyntaxPiece & { link: boolean })[] = [];
  let offset = 0;
  for (const item of pieces) {
    const end = offset + item.text.length,
      from = Math.max(offset, link.from),
      to = Math.min(end, link.to);
    if (from >= to) result.push({ ...item, link: false });
    else {
      if (from > offset)
        result.push({ ...item, text: item.text.slice(0, from - offset), link: false });
      result.push({ ...item, text: item.text.slice(from - offset, to - offset), link: true });
      if (to < end) result.push({ ...item, text: item.text.slice(to - offset), link: false });
    }
    offset = end;
  }
  return result;
}
