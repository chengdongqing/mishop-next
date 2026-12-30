import { describe, it, expect } from "vite-plus/test";
import {
  configuredDynamicTabs,
  allocateDynamicTabSlug,
  dynamicTabsInput,
  dynamicTabPath,
  dynamicTabSlugFromPath,
  validDynamicTabSlug,
  primaryDynamicTab,
} from "./dynamic-tabs";
const pageId = 314;
const overview = { slug: "overview", label: "概述", pageId };
describe("dynamic product tabs", () => {
  it("supports stable custom routes with duplicate names, specs, same shared content, and reorder", () => {
    const tabs = [
      { slug: "camera", label: "概述", pageId },
      overview,
      { slug: "specs", label: "参数", pageId },
    ];
    expect(dynamicTabsInput.parse(tabs)).toEqual(tabs);
    expect(dynamicTabPath("overview")).toBe("");
    expect(dynamicTabPath("specs")).toBe("/specs");
    expect(dynamicTabPath("camera")).toBe("/camera");
    expect(dynamicTabSlugFromPath("/")).toBe("overview");
    expect(dynamicTabSlugFromPath("/camera")).toBe("camera");
    expect(dynamicTabSlugFromPath("specs")).toBe("specs");
  });
  it("allocates stable unique hidden routes while preserving overview/specs", () => {
    const first = allocateDynamicTabSlug([]);
    expect(first).toBe("overview");
    const specs = allocateDynamicTabSlug([{ slug: first }], "specs");
    expect(specs).toBe("specs");
    const allocated = [overview, { ...overview, slug: specs, label: "参数" }];
    const other = allocateDynamicTabSlug(allocated, "specs");
    expect(other).toMatch(/^section-[0-9a-f-]{36}$/);
    expect(validDynamicTabSlug(other)).toBe(true);
    const next = allocateDynamicTabSlug([...allocated, { ...overview, slug: other }]);
    expect(new Set([first, specs, other, next]).size).toBe(4);
    const changed = [{ ...allocated[1], label: "New name" }, allocated[0]];
    expect(changed.map((t) => t.slug)).toEqual(["specs", "overview"]);
  });
  it("rejects reserved links, traversal, duplicate slugs, blank labels and reserved routes", () => {
    for (const slug of ["buy", "reviews", "../admin", "a/b", "a%2Fb", "1x", "UPPER", "__draft"])
      expect(validDynamicTabSlug(slug)).toBe(false);
    for (const tabs of [
      [overview, overview],
      [{ ...overview, label: " " }],
      [overview, { ...overview, slug: "buy" }],
      [{ ...overview, pageId: 0 }],
      [{ ...overview, pageId: -1 }],
      [{ ...overview, pageId: 1.2 }],
      [{ ...overview, pageId: "314" }],
      [{ ...overview, pageId: "99240eaa-4938-4f62-9261-69fc06359314" }],
      [{ ...overview, pageId: 2147483648 }],
    ])
      expect(dynamicTabsInput.safeParse(tabs).success).toBe(false);
  });
  it("uses the first remaining tab as root if overview is removed", () => {
    const tabs = [
      { ...overview, slug: "camera" },
      { ...overview, slug: "specs" },
    ];
    expect(dynamicTabsInput.parse(tabs)).toEqual(tabs);
    expect(primaryDynamicTab(tabs)?.slug).toBe("camera");
    expect(primaryDynamicTab([...tabs, overview])?.slug).toBe("overview");
  });
  it("retains legacy single binding and unconfigured entries separately", () => {
    expect(configuredDynamicTabs("dynamic:" + pageId)).toEqual([overview]);
    expect(configuredDynamicTabs("unconfigured")).toEqual([]);
  });
});
