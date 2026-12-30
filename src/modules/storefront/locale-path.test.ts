import { describe, expect, it } from "vite-plus/test";
import { isLocalizedAuthPath, localizedPublicHref, isStaticCatalogPath } from "./locale-path";
import { adminAppearanceScope } from "@/modules/admin/appearance/model";

describe("localized auth URL boundaries", () => {
  it("localizes exactly the public login, signup and reset paths and preserves queries", () => {
    for (const path of [
      "/auth/signin",
      "/auth/signin/email",
      "/auth/signin/phone",
      "/auth/signup",
      "/auth/reset-password",
    ]) {
      expect(isLocalizedAuthPath(path)).toBe(true);
      expect(localizedPublicHref(path + "?callback=%2Fadmin%3Fa%3D1#error", "ar")).toBe(
        "/ar" + path + "?callback=%2Fadmin%3Fa%3D1#error",
      );
    }
  });
  it("does not localize API, private settings or arbitrary external callback URLs", () => {
    for (const path of [
      "/api/auth/callback/github",
      "/account",
      "/admin",
      "/auth/signin/legacy",
      "//bad.example/auth/signin",
      "https://example.com/auth/signin",
    ])
      expect(localizedPublicHref(path, "en")).toBe(path);
    expect(localizedPublicHref("/en/auth/signin?callback=%2Fadmin", "ar")).toBe(
      "/en/auth/signin?callback=%2Fadmin",
    );
  });
  it("keeps admin callback appearance scoped to locale login paths", () => {
    expect(adminAppearanceScope("/ar/auth/signin/email", "/admin?from=foo")).toBe("login");
    expect(adminAppearanceScope("/ug/auth/signup", "/admin")).toBeNull();
    expect(adminAppearanceScope("/en/auth/signin", "//evil.example/admin")).toBe(null);
    expect(adminAppearanceScope("/ar/products/1", "/admin")).toBe(null);
  });
});

describe("localized dynamic catalog URL boundaries", () => {
  it("preserves static routing for root, reserved pages and every legal custom slug", () => {
    for (const suffix of [
      "",
      "/specs",
      "/buy",
      "/reviews",
      "/camera",
      "/overview-one",
      "/section-e83371ae-642a-40d0-ab08-4f07776884ab",
    ]) {
      for (const product of ["207", "launch-demo-xiaomi15-ultra"]) {
        const path = "/products/" + product + suffix;
        expect(isStaticCatalogPath(path)).toBe(true);
        for (const locale of ["zh-CN", "zh-TW", "en", "ar"] as const) {
          expect(localizedPublicHref(path, locale)).toBe("/" + locale + path);
        }
      }
    }
  });
  it("does not route invalid slugs or nested paths as a localized catalog tab", () => {
    for (const suffix of [
      "/UPPER",
      "/1bad",
      "/bad--route",
      "/bad-",
      "/bad/path",
      "/../admin",
      "/a%2Fb",
      "/a".repeat(65),
    ]) {
      expect(isStaticCatalogPath("/products/207" + suffix)).toBe(false);
    }
  });
});
