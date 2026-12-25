/** Explicit design-only authorization manifest shared with navigation. */
const pages = new Set([
  "/artworks",
  "/clipart-categories",
  "/additional-options",
  "/additional-products",
  "/map-styles",
  "/color-categories",
  "/multicolor-categories",
  "/font-categories",
  "/font-upload",
]);
const id = "[1-9][0-9]*";
export function designPageAllowed(path: string) {
  return (
    pages.has(path) ||
    new RegExp("^/artworks/" + id + "(?:/" + id + ")?$").test(path) ||
    new RegExp("^/artworks/create(?:/" + id + ")?$").test(path)
  );
}
export function designReturnAllowed(path: string) {
  return path === "/artworks" || new RegExp("^/artworks/" + id + "$").test(path);
}
const category =
  "(?:artwork-categories|clipart-categories|additional-options|additional-products|color-categories|font-categories|multicolor-categories|map-styles)";
const exact = (s: string) => new RegExp("^/api/customization/v1/" + s + "$");
const permissions: ReadonlyArray<{ path: RegExp; methods: readonly string[] }> = [
  { path: exact("artworks"), methods: ["GET", "POST"] },
  { path: exact("artworks/" + id), methods: ["GET", "PATCH", "DELETE"] },
  { path: exact("artworks/" + id + "/clone"), methods: ["POST"] },
  { path: exact("artworks/imports"), methods: ["POST"] },
  { path: exact("artworks/imports/" + id), methods: ["GET"] },
  { path: exact(category), methods: ["GET", "POST"] },
  { path: exact(category + "/" + id), methods: ["GET", "PATCH", "DELETE"] },
  { path: exact(category + "/" + id + "/clone"), methods: ["POST"] },
  { path: exact("clipart-categories/tree"), methods: ["GET"] },
  {
    path: exact("clipart-categories/" + id + "/(?:ancestors|tree-resources)"),
    methods: ["GET"],
  },
  { path: exact("resource-relations"), methods: ["GET", "POST"] },
  { path: exact("resource-relations/" + id), methods: ["PATCH", "DELETE"] },
  { path: exact("resource-relations/order"), methods: ["PATCH"] },
  { path: exact("custom-fonts"), methods: ["GET", "POST"] },
  { path: exact("custom-fonts/all"), methods: ["GET"] },
  { path: exact("custom-fonts/" + id), methods: ["PATCH", "DELETE"] },
  { path: exact("plan-images"), methods: ["GET", "POST"] },
  { path: exact("plan-images/" + id), methods: ["PATCH", "DELETE"] },
  {
    path: exact("fonts/google(?:/[^/]+)?"),
    methods: ["GET"],
  },
  { path: exact("assets"), methods: ["POST"] },
  { path: /^\/api\/customization\/media\/[a-zA-Z0-9_-]{1,128}$/, methods: ["GET"] },
  { path: exact("image-effects/apply"), methods: ["POST"] },
  { path: exact("image-effects"), methods: ["GET"] },
  { path: exact("music/(?:search|recommendations)"), methods: ["GET"] },
  { path: exact("products/sku-options"), methods: ["GET"] },
  { path: exact("(?:shop/config|languages|translations)"), methods: ["GET"] },
  // Stable historical resource URLs already persisted in design documents.
  { path: /^\/api\/google-font\/[a-zA-Z0-9_-]{1,128}$/, methods: ["GET"] },
  { path: /^\/api\/media\/[a-zA-Z0-9_-]{1,128}$/, methods: ["GET"] },
  { path: exact("session"), methods: ["GET", "POST", "DELETE"] },
];
export function designApiAllowed(path: string, method: string) {
  const verb = method === "HEAD" ? "GET" : method;
  return permissions.some((row) => row.path.test(path) && row.methods.includes(verb));
}
