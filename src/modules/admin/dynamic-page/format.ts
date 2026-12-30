import "server-only";
import { format } from "vite-plus/fmt";
export type DynamicCodeLanguage = "tsx" | "jsx" | "html" | "css";
/** Existing project formatter, parser selected by a fixed synthetic extension.
 * Never load page modules, run user code, sort imports/classes or rewrite files. */
export async function formatDynamicText(language: DynamicCodeLanguage, source: string) {
  if (
    !["tsx", "jsx", "html", "css"].includes(language) ||
    typeof source !== "string" ||
    source.length > 100000
  )
    return { ok: false as const, error: "Invalid source" };
  try {
    const result = await format("dynamic-page." + language, source, {
      htmlWhitespaceSensitivity: "css",
      embeddedLanguageFormatting: "auto",
      sortImports: false,
      sortTailwindcss: false,
    });
    if (result.errors.length) return { ok: false as const, error: result.errors[0].message };
    if (result.code.length > 100000)
      return { ok: false as const, error: "Formatted source exceeds 100 KB" };
    return { ok: true as const, code: result.code };
  } catch {
    return { ok: false as const, error: "Formatter unavailable" };
  }
}
