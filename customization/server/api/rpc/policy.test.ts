import { beforeEach, expect, it, vi } from "vite-plus/test";
import { invokeBusinessRpc } from "./policy";
const { permission, header } = vi.hoisted(() => ({ permission: vi.fn(), header: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({ headers: header }));
vi.mock("@pod/server/auth", () => ({ customizationPermission: permission }));
vi.mock("@pod/server/domain", () => ({ DomainError: class DomainError extends Error {} }));
vi.mock("@pod/server/google-fonts", () => ({
  GoogleFontsError: class GoogleFontsError extends Error {},
}));
vi.mock("@pod/server/music-catalog", () => ({
  MusicCatalogError: class MusicCatalogError extends Error {},
}));
beforeEach(() => {
  permission.mockReset();
  header.mockReset();
  header.mockResolvedValue(
    new Headers({
      host: "shop.example",
      origin: "https://shop.example",
      "x-forwarded-proto": "https",
    }),
  );
});
it("authorizes every named query/mutation independently of client input", async () => {
  const procedure = vi.fn(() => 1);
  permission.mockResolvedValue("anonymous");
  expect(await invokeBusinessRpc(procedure, "read")).toMatchObject({
    ok: false,
    error: { code: "UNAUTHORIZED" },
  });
  permission.mockResolvedValue("forbidden");
  expect(await invokeBusinessRpc(procedure, "read")).toMatchObject({
    ok: false,
    error: { code: "FORBIDDEN" },
  });
  permission.mockResolvedValue("reader");
  expect(await invokeBusinessRpc(procedure, "edit")).toMatchObject({
    ok: false,
    error: { code: "FORBIDDEN" },
  });
  expect(await invokeBusinessRpc(procedure, "read")).toEqual({ ok: true, data: 1 });
  permission.mockResolvedValue("editor");
  expect(await invokeBusinessRpc(procedure, "edit")).toEqual({ ok: true, data: 1 });
  expect(procedure).toHaveBeenCalledTimes(2);
});
it("rejects mismatched origin/protocol and cross-site metadata before auth/handler", async () => {
  const procedure = vi.fn();
  for (const headers of [
    { host: "shop.example", origin: "https://other.example" },
    { host: "shop.example", origin: "http://shop.example", "x-forwarded-proto": "https" },
    { host: "shop.example", "sec-fetch-site": "cross-site" },
  ]) {
    header.mockResolvedValue(
      new Headers(
        Object.entries(headers).filter(
          (entry): entry is [string, string] => typeof entry[1] === "string",
        ),
      ),
    );
    expect(await invokeBusinessRpc(procedure, "read")).toMatchObject({
      ok: false,
      error: { code: "FORBIDDEN" },
    });
  }
  expect(permission).not.toHaveBeenCalled();
  expect(procedure).not.toHaveBeenCalled();
});
it("direct business inputs preserve types, validate size and never bypass authorization", async () => {
  const input = { id: 12, name: "Design", enabled: false };
  const action = vi.fn((data: typeof input) => data);
  permission.mockResolvedValue("reader");
  expect(await invokeBusinessRpc(action, "edit", input)).toMatchObject({
    ok: false,
    error: { code: "FORBIDDEN" },
  });
  expect(action).not.toHaveBeenCalled();
  permission.mockResolvedValue("editor");
  expect(await invokeBusinessRpc(action, "edit", input)).toEqual({ ok: true, data: input });
  expect(
    await invokeBusinessRpc((v: string) => v, "edit", "x".repeat(20 * 1024 * 1024)),
  ).toMatchObject({ ok: false, error: { code: "PAYLOAD_TOO_LARGE" } });
  expect(await invokeBusinessRpc((x: number, y: boolean) => [x, y], "read", 12, false)).toEqual({
    ok: true,
    data: [12, false],
  });
  const form = new FormData();
  form.set("file", new File(["a"], "test.png"));
  expect(
    await invokeBusinessRpc((v: FormData) => (v.get("file") as File).name, "edit", form),
  ).toEqual({ ok: true, data: "test.png" });
});
