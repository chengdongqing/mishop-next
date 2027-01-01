import { expect, it } from "vite-plus/test";
import { RendererRegistry, defineEngineAdapters, resolveEngineAdapter } from "./engine-contract";

it("registers interchangeable implementations behind one typed contract", () => {
  type Backend = { draw(): string };
  const registry = new RendererRegistry<"svg" | "canvas" | "future", Backend>();
  registry.register("svg", { draw: () => "vector" });
  registry.register("canvas", { draw: () => "raster" });
  expect(registry.resolve("canvas").draw()).toBe("raster");
  expect(() => registry.resolve("future")).toThrow("unavailable");
  registry.register("future", { draw: () => "gpu" });
  expect(registry.resolve("future").draw()).toBe("gpu");
  expect(() => registry.register("canvas", { draw: () => "wrong" })).toThrow("already registered");
  expect(registry.values().map((x) => x.draw())).toEqual(["vector", "raster", "gpu"]);
});
it("resolves built-ins explicitly without silent SVG fallback", () => {
  const adapters = defineEngineAdapters({ svg: () => "svg", canvas: () => "canvas" });
  expect(resolveEngineAdapter(adapters, "svg")()).toBe("svg");
  expect(resolveEngineAdapter(adapters, "canvas")()).toBe("canvas");
});
