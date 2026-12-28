import { expect, it } from "vite-plus/test";
import { readFile, readdir } from "node:fs/promises";
import { join, relative } from "node:path";
import inventory from "../../../docs/mobile-api-routes.json";
it("documented REST resources match implemented route methods exactly", async () => {
  const root = join(process.cwd(), "src/app/api/v1");
  const files = (await readdir(root, { recursive: true })).filter((name) =>
    name.endsWith("/route.ts"),
  );
  const actual = await Promise.all(
    files.map(async (name) => {
      const code = await readFile(join(root, name), "utf8");
      const methods = [
        ...new Set(
          [
            ...code.matchAll(/\bas\s+(GET|POST|PATCH|DELETE|PUT)\b/g),
            ...code.matchAll(/export\s+async\s+function\s+(GET|POST|PATCH|DELETE|PUT)\b/g),
          ].map((m) => m[1]),
        ),
      ].sort();
      return {
        path: ("/api/v1/" + relative(root, join(root, name).replace(/\/route\.ts$/, ""))).replace(
          /\[([^\]]+)\]/g,
          "{$1}",
        ),
        methods,
      };
    }),
  );
  expect(actual.sort((a, b) => a.path.localeCompare(b.path))).toEqual(
    [...inventory].sort((a, b) => a.path.localeCompare(b.path)),
  );
});
