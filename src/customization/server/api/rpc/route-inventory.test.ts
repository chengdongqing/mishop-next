import { expect, it } from "vite-plus/test";
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
it("native customization exposes only approved resource routes and the scoped upload mutation", () => {
  const root = join(process.cwd(), "src/app/api/customization");
  const files: string[] = [];
  function walk(directory: string) {
    for (const entry of readdirSync(directory, { withFileTypes: true })) {
      const path = join(directory, entry.name);
      if (entry.isDirectory()) walk(path);
      else if (entry.name === "route.ts") files.push(relative(root, path));
    }
  }
  walk(root);
  expect(files.sort()).toEqual([
    "buyer-uploads/[id]/preview/route.ts",
    "buyer-uploads/route.ts",
    "effect-previews/[kind]/[itemId]/route.ts",
    "google-font/[key]/route.ts",
    "guest-effect-previews/[id]/route.ts",
    "media/[key]/route.ts",
    "public-preview/[productId]/[revision]/assets/[key]/route.ts",
    "public-preview/[productId]/[revision]/mockups/[key]/route.ts",
  ]);
  for (const path of files) {
    const source = readFileSync(join(root, path), "utf8");
    if (path === "buyer-uploads/route.ts") {
      expect(source).toMatch(/export async function POST\b/);
      expect(source).toContain("nativeCheckoutRequestAllowed");
      expect(source).not.toMatch(
        /export (?:const|async function|function) (?:GET|PUT|PATCH|DELETE)\b/,
      );
      continue;
    }
    expect(source).toMatch(/export (?:const|async function|function) GET\b/);
    expect(source).not.toMatch(
      /export (?:const|async function|function) (?:POST|PUT|PATCH|DELETE)\b/,
    );
  }
});
