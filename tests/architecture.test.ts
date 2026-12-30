import { readFileSync } from "node:fs";
import { relative, resolve, sep } from "node:path";
import ts from "typescript-compiler-api";
import { beforeAll, expect, it } from "vite-plus/test";

const root = process.cwd();
const sources = new Map<string, Set<string>>();
type Edge = `${string} -> ${string}`;

beforeAll(() => {
  const config = ts.readConfigFile(resolve(root, "tsconfig.json"), ts.sys.readFile);
  const { options, errors } = ts.convertCompilerOptionsFromJson(
    config.config.compilerOptions,
    root,
  );
  expect(errors).toEqual([]);
  const extensions = [".ts", ".tsx", ".mts", ".cts", ".js", ".jsx", ".mjs", ".cjs"];
  const excludes = [
    "**/node_modules/**",
    "**/.next/**",
    "**/dist/**",
    "**/out/**",
    "**/coverage/**",
  ];
  const inputs = ts.sys
    .readDirectory(root, extensions, excludes)
    .filter((file) => !/\.(?:test|spec|d)\.[cm]?[jt]sx?$/.test(file));
  const local = new Set(inputs);
  const cache = ts.createModuleResolutionCache(root, (file) => file, options);
  const projectPath = (file: string) => relative(root, file).split(sep).join("/");

  for (const file of inputs) {
    const source = readFileSync(file, "utf8");
    const targets = new Set<string>();
    for (const { fileName } of ts.preProcessFile(source, true, true).importedFiles) {
      if (!fileName.startsWith(".") && !fileName.startsWith("@/") && !fileName.startsWith("@pod/"))
        continue;
      const { resolvedModule } = ts.resolveModuleName(fileName, file, options, ts.sys, cache);
      if (resolvedModule && local.has(resolvedModule.resolvedFileName))
        targets.add(projectPath(resolvedModule.resolvedFileName));
    }
    sources.set(projectPath(file), targets);
  }
});

function crossesBoundary(from: string, to: string) {
  if (from.startsWith("src/infrastructure/"))
    return /^src\/(app|services|modules|customization|components|contexts|jobs)\//.test(to);
  if (from.startsWith("src/modules/") && /^src\/(app|services)\//.test(to)) return true;
  return /^src\/modules\/(orders|auth)\//.test(from) && to.startsWith("src/modules/payments/");
}

it("rejects reverse imports across the tested layer and payment boundaries", () => {
  expect(sources.has("src/infrastructure/database.ts")).toBe(true);
  expect(sources.has("src/modules/orders/create.ts")).toBe(true);
  expect(sources.has("src/modules/payments/service.ts")).toBe(true);
  const violations: Edge[] = [];
  for (const [from, targets] of sources)
    for (const to of targets) if (crossesBoundary(from, to)) violations.push(`${from} -> ${to}`);
  expect(violations.sort()).toEqual([]);
});

it("keeps the production source graph acyclic, including type dependencies", () => {
  const visited = new Set<string>();
  const active = new Set<string>();
  const path: string[] = [];
  const cycles: string[] = [];
  function visit(file: string) {
    if (active.has(file)) {
      cycles.push([...path.slice(path.indexOf(file)), file].join(" -> "));
      return;
    }
    if (visited.has(file)) return;
    visited.add(file);
    active.add(file);
    path.push(file);
    for (const target of sources.get(file) ?? []) visit(target);
    path.pop();
    active.delete(file);
  }
  for (const file of sources.keys()) visit(file);
  expect(cycles).toEqual([]);
});
