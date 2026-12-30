/** Keep this helper dependency-free: the locale proxy must use precisely the
 * same rules as the catalog binding validator and the dynamic route. */
export const validDynamicTabSlug = (slug: string) =>
  /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/.test(slug) &&
  slug.length <= 64 &&
  !["buy", "reviews"].includes(slug);
export const dynamicTabPath = (slug: string) => (slug === "overview" ? "" : "/" + slug);
export const dynamicTabSlugFromPath = (path: string) => path.replace(/^\//, "") || "overview";
