import { DYNAMIC_MEDIA_CSP } from "./media-policy";
import type { DynamicPageDraft } from "./drafts";
export type DynamicCompilerAssets = {
  compiler: string;
  runtime: string;
  theme: string;
  samples: Record<"watch" | "speaker" | "fragrance" | "material" | "wrap" | "vehicle", string>;
};
export type DynamicBuild = { js: string; css: string; html: string };
export function buildDynamicPreview(
  assets: DynamicCompilerAssets,
  draft: DynamicPageDraft,
  signal?: AbortSignal,
): Promise<DynamicBuild> {
  return new Promise((resolve, reject) => {
    const aborted = () => new DOMException("Build cancelled", "AbortError");
    if (signal?.aborted) {
      reject(aborted());
      return;
    }
    const url = URL.createObjectURL(new Blob([assets.compiler], { type: "text/javascript" }));
    let worker: Worker;
    try {
      worker = new Worker(url);
    } catch (error) {
      URL.revokeObjectURL(url);
      reject(error);
      return;
    }
    let settled = false;
    const stop = () => {
      if (settled) return false;
      settled = true;
      clearTimeout(timer);
      worker.terminate();
      URL.revokeObjectURL(url);
      signal?.removeEventListener("abort", onAbort);
      return true;
    };
    const onAbort = () => {
      if (stop()) reject(aborted());
    };
    const timer = setTimeout(() => {
      if (stop()) reject(Error("Timeout"));
    }, 15000);
    signal?.addEventListener("abort", onAbort, { once: true });
    worker.onerror = (event) => {
      if (stop()) reject(Error(event.message));
    };
    worker.onmessage = ({ data }) => {
      if (!stop()) return;
      if (data?.error) reject(Error(data.error));
      else if (
        data &&
        typeof data.js === "string" &&
        typeof data.css === "string" &&
        typeof data.html === "string"
      )
        resolve(data);
      else reject(Error("Invalid build"));
    };
    try {
      worker.postMessage({
        source: draft.source,
        theme: assets.theme,
        format: draft.format,
        customCss: draft.customCss,
        tailwind: draft.tailwind,
      });
    } catch (error) {
      if (stop()) reject(error);
    }
  });
}
const safeScript = (text: string) => text.replace(/<\/script/gi, "<\\/script");
/** The captured HTML or HTML source is inert inside an opaque iframe. The
 * server checks the static snapshot before publishing; no user JS runs in Node. */
export function dynamicPreviewDocument(
  runtime: string,
  build: DynamicBuild,
  format: DynamicPageDraft["format"],
  captureToken = "",
  published = false,
  previewTopInset?: number,
  previewCanvasTheme?: "light" | "dark",
  previewCanvasBackground?: string,
) {
  const code =
    format === "html"
      ? runtime +
        "\nwindow.renderStoryHtml(" +
        JSON.stringify(build.html) +
        "," +
        JSON.stringify(build.css) +
        ");" +
        // The HTML renderer is synchronous; the parent can now remove its
        // loading skeleton after the actual child has received the document.
        (captureToken
          ? "\nwindow.parent.postMessage({type:'mishop-dynamic-preview-ready',token:" +
            JSON.stringify(captureToken) +
            "},'*');"
          : "")
      : runtime +
        "\n;(()=>{const exports={};\n" +
        build.js +
        "\nwindow.renderStory(exports.default," +
        JSON.stringify(build.css) +
        "," +
        JSON.stringify(captureToken) +
        "," +
        JSON.stringify(published) +
        ")})();";
  const escapeRelay = published
    ? ""
    : '\nwindow.addEventListener("keydown",event=>{if(event.key==="Escape"&&!event.defaultPrevented)window.parent.postMessage({type:"mishop-dynamic-preview-escape"},"*")});';
  // Only the fullscreen product-preview opts into an inset. The actual
  // authored document still scrolls normally under the administrator's glass
  // bar. Geometry updates can only set a bounded numeric padding value.
  const inset =
    !published && previewTopInset !== undefined
      ? Math.max(0, Math.min(1000, Number.isFinite(previewTopInset) ? previewTopInset : 0))
      : undefined;
  const insetRelay =
    inset === undefined
      ? ""
      : `
window.addEventListener("message",event=>{const d=event.data;if(event.source===window.parent&&d?.type==="mishop-dynamic-preview-inset"&&typeof d.inset==="number"&&Number.isFinite(d.inset)&&d.inset>=0&&d.inset<=1000)document.body.style.paddingTop=d.inset+"px"});`;
  // The regular code-editor viewport remains color-accurately white. The
  // full-screen product preview instead inherits its real storefront canvas
  // through the opaque frames; authored backgrounds are untouched.
  // An opaque embedded browsing context may be painted with the browser's
  // own Canvas color even when CSS is transparent (notably dark mode).
  // Reuse the parent's computed storefront background on the document root.
  // JSON encoding and CSSOM assignment keep CSS separate from script syntax.
  const canvasInitializer =
    !published &&
    previewCanvasTheme &&
    previewCanvasBackground &&
    previewCanvasBackground.length <= 2000
      ? "document.documentElement.style.background=" +
        JSON.stringify(previewCanvasBackground) +
        ";document.documentElement.style.backgroundAttachment='fixed';"
      : "";
  const canvasScheme =
    !published && previewCanvasTheme
      ? `html{color-scheme:${previewCanvasTheme};background:transparent}`
      : "";
  const canvas =
    !published && previewCanvasTheme
      ? `background:transparent;color:${previewCanvasTheme === "dark" ? "#f3f4f6" : "#20232a"}`
      : "background:white;color:#16181b";
  const markup = published
    ? '<template shadowrootmode="open"><style data-story-style>' +
      build.css.replace(/<\/style/gi, "<\\/style") +
      "</style><div data-story-mount>" +
      build.html +
      "</div></template>"
    : "";
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="referrer" content="no-referrer"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; ${DYNAMIC_MEDIA_CSP} connect-src 'none'; form-action 'none'; base-uri 'none'"><style>${canvasScheme}body{margin:0;${canvas}${inset === undefined ? "" : ";padding-top:" + inset + "px"}}</style></head><body><div id="story">${markup}</div>${runtime ? "<script>" + safeScript(canvasInitializer + code + escapeRelay + insetRelay) + "</script>" : ""}</body></html>`;
}
