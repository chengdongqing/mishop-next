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
writeFileSync(
  resolve(out, "assets.json"),
  JSON.stringify({
    compiler: bundle("compiler.ts"),
    runtime: bundle("runtime.tsx"),
    samples: {
      watch: readFileSync(resolve(dir, "aurora.tsx"), "utf8"),
      speaker: readFileSync(resolve(dir, "pulse.tsx"), "utf8"),
      xiaomi: readFileSync(resolve(dir, "xiaomi.tsx"), "utf8"),
      iphone: readFileSync(resolve(dir, "iphone.tsx"), "utf8"),
      yu7: readFileSync(resolve(dir, "yu7.tsx"), "utf8"),
      fragrance: readFileSync(resolve(dir, "folio.tsx"), "utf8"),
    },
    theme: readFileSync("node_modules/tailwindcss/theme.css", "utf8"),
  }),
);
console.log(resolve(out, "assets.json"));
