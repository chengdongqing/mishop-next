import { beforeEach, expect, it, vi } from "vite-plus/test";
import { invokeRpc } from "./policy";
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
  expect(await invokeRpc(procedure, "read")).toMatchObject({
    ok: false,
    error: { code: "UNAUTHORIZED" },
  });
  permission.mockResolvedValue("forbidden");
  expect(await invokeRpc(procedure, "read")).toMatchObject({
    ok: false,
    error: { code: "FORBIDDEN" },
  });
  permission.mockResolvedValue("reader");
  expect(await invokeRpc(procedure, "edit")).toMatchObject({
    ok: false,
    error: { code: "FORBIDDEN" },
  });
  expect(await invokeRpc(procedure, "read")).toEqual({ ok: true, data: 1 });
  permission.mockResolvedValue("editor");
  expect(await invokeRpc(procedure, "edit")).toEqual({ ok: true, data: 1 });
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
    expect(await invokeRpc(procedure, "read")).toMatchObject({
      ok: false,
      error: { code: "FORBIDDEN" },
    });
  }
  expect(permission).not.toHaveBeenCalled();
  expect(procedure).not.toHaveBeenCalled();
});
it("bounds and normalizes serializable data, preserves multipart File", async () => {
  permission.mockResolvedValue("editor");
  const procedure = vi.fn((context) => ({
    params: context.params,
    query: context.query.get("page"),
    body: context.body,
  }));
  expect(
    await invokeRpc(procedure, "edit", {
      params: { id: 7 },
      query: { page: 2 },
      body: { name: "Native", empty: undefined },
    }),
  ).toEqual({ ok: true, data: { params: { id: "7" }, query: "2", body: { name: "Native" } } });
  expect(await invokeRpc(procedure, "edit", { params: { id: undefined } })).toMatchObject({
    ok: false,
    error: { code: "BAD_REQUEST" },
  });
  expect(await invokeRpc(procedure, "edit", { body: "x".repeat(20 * 1024 * 1024) })).toMatchObject({
    ok: false,
    error: { code: "PAYLOAD_TOO_LARGE" },
  });
  const form = new FormData();
  form.append("file", new File([new Uint8Array([1, 2, 3])], "test.png"));
  const read = vi.fn((context) => context.form.get("file").name);
  expect(await invokeRpc(read, "edit", { form })).toEqual({ ok: true, data: "test.png" });
  expect(await invokeRpc(read, "edit", { form, body: {} })).toMatchObject({
    ok: false,
    error: { code: "BAD_REQUEST" },
  });
});
