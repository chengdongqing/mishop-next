import { beforeEach, expect, it, vi } from "vite-plus/test";
import * as actions from "../../../services/rpc-actions";
import { uploadFile, fetchAllLanguages } from "../../../services/common";
const mock = vi.hoisted(() => ({
  permission: vi.fn(),
  runDomain: vi.fn(),
  upload: vi.fn(),
  fonts: vi.fn(),
}));
vi.mock("@pod/server/auth", () => ({ customizationPermission: mock.permission }));
vi.mock("next/headers", () => ({
  headers: async () =>
    new Headers({ host: "local.test", origin: "https://local.test", "x-forwarded-proto": "https" }),
}));
vi.mock("@pod/server/api/operations", () => ({
  runDomain: mock.runDomain,
  googleFontFamilies: mock.fonts,
  searchMusic: vi.fn(),
}));
vi.mock("@pod/server/api/media-operations", () => ({ uploadMedia: mock.upload }));
vi.mock("@pod/server/imports/teeinblue-jobs", () => ({
  startTeeinblueJob: vi.fn(),
  listTeeinblueJobs: vi.fn(),
  clearTeeinblueJobHistory: vi.fn(),
}));
vi.mock("@pod/utils/notification", () => ({ notification: undefined }));
beforeEach(() => {
  vi.resetAllMocks();
  mock.permission.mockResolvedValue("editor");
});
it("real admin upload client sends actual FormData to the named action with server-owned admin scope", async () => {
  mock.upload.mockResolvedValue({
    key: "fixture",
    url: "/api/customization/media/fixture",
    name: "test.png",
  });
  const file = new File(["png"], "test.png", { type: "image/png" });
  expect((await uploadFile(file)).data).toMatchObject({
    name: "test.png",
    fullurl: "/api/customization/media/fixture",
  });
  const [form, admin, effects] = mock.upload.mock.calls[0];
  expect(form.get("file")).toEqual(file);
  expect(admin).toBe(true);
  expect(effects).toBe(false);
  const duplicate = new FormData();
  duplicate.append("file", file);
  duplicate.append("file", file);
  expect(await actions.uploadAdminAsset(duplicate)).toMatchObject({
    ok: false,
    error: { code: "BAD_REQUEST" },
  });
  mock.permission.mockResolvedValue("reader");
  expect(await actions.uploadAdminAsset(form)).toMatchObject({
    ok: false,
    error: { code: "FORBIDDEN" },
  });
  expect(mock.upload).toHaveBeenCalledTimes(1);
});
it("metadata direct parameters keep validation and reader access", async () => {
  mock.permission.mockResolvedValue("reader");
  mock.runDomain.mockResolvedValue([{ lang: "en", name: "English" }]);
  expect((await fetchAllLanguages()).data).toEqual([{ lang: "en", name: "English" }]);
  expect(mock.runDomain).toHaveBeenCalledWith("lang", "getList", { is_all: 1 }, false);
  mock.fonts.mockResolvedValue([]);
  expect(await actions.listGoogleFonts("Sample")).toEqual({ ok: true, data: { items: [] } });
  expect(mock.fonts).toHaveBeenCalledWith("Sample");
  expect(await actions.musicSearch({ page: 0 })).toMatchObject({
    ok: false,
    error: { code: "BAD_REQUEST" },
  });
});
