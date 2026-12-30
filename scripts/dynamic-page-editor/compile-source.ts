// Pure bounded parser and emitter. Never evaluate uploaded JS; used by worker and publish validation.
import {
  allowedDynamicCss,
  allowedDynamicSnapshotMedia,
} from "../../src/modules/admin/dynamic-page/media-policy";
import ts from "typescript";
import { compile } from "tailwindcss";
export type DynamicCompilerInput = {
  source: string;
  theme: string;
  format: "tsx" | "jsx" | "html";
  tailwind: boolean;
  customCss: string;
};
export async function compileDynamicSource(data: DynamicCompilerInput) {
  const { source, theme, format, tailwind, customCss } = data;
  if (!source.trim() || source.length > 100000 || customCss.length > 100000)
    throw Error("1–100000 characters per file");
  if (!["tsx", "jsx", "html"].includes(format)) throw Error("Unsupported format");
  const classes = new Set<string>();
  const collect = (value: string) => {
    for (const part of value.split(/\s+/))
      if (/^[a-z0-9:/._%[\]#(),!&=+@~-]{1,160}$/i.test(part)) classes.add(part);
  };
  let js = "",
    html = "";
  if (format === "html") {
    // HTML fragments are rendered as markup, never evaluated as script. CSS
    // animations are supported; behavioral logic belongs to React sources.
    if (
      /<\s*(?:script|iframe|object|embed|base|meta|link)\b/i.test(source) ||
      /\bon[a-z]+\s*=/i.test(source) ||
      /javascript\s*:/i.test(source)
    )
      throw Error(
        "HTML fragments cannot contain scripts, event handlers, external embeds or metadata",
      );
    if (!allowedDynamicSnapshotMedia(source))
      throw Error("Media URL is outside the authorized Xiaomi media directory or inline images.");
    for (const match of source.matchAll(/\bclass\s*=\s*(["'])([\s\S]*?)\1/g)) collect(match[2]);
    html = source;
  } else {
    const filename = format === "tsx" ? "Story.tsx" : "Story.jsx";
    const tree = ts.createSourceFile(
      filename,
      source,
      ts.ScriptTarget.ESNext,
      true,
      format === "tsx" ? ts.ScriptKind.TSX : ts.ScriptKind.JSX,
    );
    const visit = (node: ts.Node) => {
      if (ts.isImportDeclaration(node) || ts.isImportEqualsDeclaration(node)) {
        throw Error(
          "Remove import statements. React is supplied by the editor; external modules are not supported in single-file pages.",
        );
      }
      if (
        ts.isExportDeclaration(node) ||
        node.kind === ts.SyntaxKind.ImportKeyword ||
        ts.isImportTypeNode(node) ||
        ts.isMetaProperty(node) ||
        (ts.isIdentifier(node) &&
          [
            "require",
            "eval",
            "Function",
            "process",
            "fetch",
            "XMLHttpRequest",
            "WebSocket",
            "Worker",
            "importScripts",
          ].includes(node.text))
      )
        throw Error("No imports, network or dynamic code · " + node.getText(tree).slice(0, 40));
      if (ts.isStringLiteralLike(node)) collect(node.text);
      ts.forEachChild(node, visit);
    };
    visit(tree);
    if (
      !tree.statements.some(
        (node) =>
          ts.isExportAssignment(node) ||
          (ts.isFunctionDeclaration(node) &&
            node.modifiers?.some((m) => m.kind === ts.SyntaxKind.DefaultKeyword)),
      )
    )
      throw Error("export default function Story() { … }");
    const result = ts.transpileModule(source, {
      fileName: filename,
      reportDiagnostics: true,
      compilerOptions: {
        target: ts.ScriptTarget.ES2022,
        module: ts.ModuleKind.CommonJS,
        jsx: ts.JsxEmit.React,
      },
    });
    const issue = result.diagnostics?.find((d) => d.category === ts.DiagnosticCategory.Error);
    if (issue)
      throw Error(
        "TS" + issue.code + " · " + ts.flattenDiagnosticMessageText(issue.messageText, " "),
      );
    js = result.outputText;
  }
  if (classes.size > 1000) throw Error("Too many classes");
  if (/@import\b/i.test(customCss)) throw Error("External CSS imports are not supported");
  if (!allowedDynamicCss(customCss))
    throw Error("CSS media URL is outside the authorized Xiaomi image directory or inline images.");
  const generated = tailwind
    ? (await compile(theme + "\n@tailwind utilities;")).build([...classes])
    : "";
  const css =
    ":host{display:block;font:16px/1.4 system-ui,sans-serif}*,*::before,*::after{box-sizing:border-box}h1,h2,p{margin:0}\n" +
    generated +
    "\n" +
    customCss;
  return { js, css, html };
}
