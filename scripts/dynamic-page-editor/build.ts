// Bundle fixed, repository-owned compiler/runtime for the isolated admin editor.
import { execFileSync } from "node:child_process";
import { readFileSync, mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
const dir = resolve("scripts/dynamic-page-editor");
const out = resolve("scripts/dist/dynamic-page-editor");
mkdirSync(out, { recursive: true });
function bundle(entry: string) {
  return execFileSync(
    resolve("node_modules/.bin/esbuild"),
    [
      resolve(dir, entry),
      "--bundle",
      "--platform=browser",
      "--target=es2022",
      "--minify",
      "--legal-comments=inline",
      '--define:process.env.NODE_ENV="production"',
    ],
    { maxBuffer: 16 * 1024 * 1024, encoding: "utf8" },
  );
}
/** The dynamic editor accepts single-file TSX. Use the same owned
 * shader, fallback and React view without introducing an external import. */
function graphicsExample(
  name: string,
  entries = ["surface.ts", "gpu.ts", "fallback.ts", "index.tsx"],
) {
  const directory = resolve("src/components/graphics", name);
  return entries
    .map((name) => {
      const source = readFileSync(resolve(directory, name), "utf8")
        .replace(/^"use client";\s*/m, "")
        .replace(/^import[\s\S]*?;\r?\n/gm, "");
      return name === "index.tsx" ? source : source.replace(/^export\s+/gm, "");
    })
    .join("\n");
}
writeFileSync(
  resolve(out, "assets.json"),
  JSON.stringify({
    compiler: bundle("compiler.ts"),
    runtime: bundle("runtime.tsx"),
    samples: {
      watch: readFileSync(resolve(dir, "aurora.tsx"), "utf8"),
      speaker: readFileSync(resolve(dir, "pulse.tsx"), "utf8"),
      fragrance: readFileSync(resolve(dir, "folio.tsx"), "utf8"),
      material: graphicsExample("material-study"),
      wrap: graphicsExample("wrap-study"),
      vehicle: graphicsExample("vehicle-study", ["scene.ts", "gpu.ts", "fallback.ts", "index.tsx"]),
    },
    theme: readFileSync("node_modules/tailwindcss/theme.css", "utf8"),
  }),
);
console.log(resolve(out, "assets.json"));
