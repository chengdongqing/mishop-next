import { describe, expect, it } from "vite-plus/test";
import { isLocalizedAuthPath, localizedPublicHref } from "./locale-path";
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
