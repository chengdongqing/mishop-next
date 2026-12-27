import { beforeEach, expect, it, vi } from "vite-plus/test";
import {
  enqueueTeeinblueImport,
  listTeeinblueJobs,
  clearTeeinblueJobHistory,
} from "../../../services/teeinblueImport";
import { startTeeinblueImport } from "../../../services/rpc-actions";

const mocks = vi.hoisted(() => ({
  permission: vi.fn(),
  start: vi.fn(),
  list: vi.fn(),
  clear: vi.fn(),
}));
vi.mock("@pod/server/auth", () => ({ customizationPermission: mocks.permission }));
vi.mock("next/headers", () => ({
  headers: () =>
    Promise.resolve(
      new Headers({
        host: "shop.example",
        origin: "https://shop.example",
        "x-forwarded-proto": "https",
      }),
    ),
}));
vi.mock("@pod/server/imports/teeinblue-jobs", () => ({
  startTeeinblueJob: mocks.start,
  listTeeinblueJobs: mocks.list,
  clearTeeinblueJobHistory: mocks.clear,
}));
vi.mock("@pod/utils/notification", () => ({ notification: undefined }));
beforeEach(() => {
  vi.resetAllMocks();
  mocks.permission.mockResolvedValue("editor");
});
it("existing import UI uses named action with typed job DTO and actual guarded job operations", async () => {
  const input = {
    sourceUrl: "https://example.test/campaign",
    categoryId: 4,
    downloadAssets: false,
  };
  mocks.start.mockResolvedValue({ id: 7, status: "queued" });
  mocks.list.mockResolvedValue({ items: [{ id: 7 }] });
  mocks.clear.mockResolvedValue({ removedIds: [7] });
  expect((await enqueueTeeinblueImport(input)).data).toMatchObject({ id: 7 });
  expect(mocks.start).toHaveBeenCalledWith(input);
  expect(await listTeeinblueJobs()).toEqual([{ id: 7 }]);
  expect(await clearTeeinblueJobHistory(7)).toEqual([7]);
  expect(mocks.clear).toHaveBeenCalledWith(7);
  expect(await clearTeeinblueJobHistory()).toEqual([7]);
  expect(mocks.clear).toHaveBeenLastCalledWith();
});
it("rejects malformed import fields and non-editors before queue operations", async () => {
  expect(await startTeeinblueImport({ sourceUrl: "", categoryId: 4 })).toMatchObject({
    ok: false,
    error: { code: "BAD_REQUEST" },
  });
  mocks.permission.mockResolvedValue("reader");
  expect(
    await startTeeinblueImport({ sourceUrl: "https://example.test/campaign", categoryId: 4 }),
  ).toMatchObject({ ok: false, error: { code: "FORBIDDEN" } });
  expect(mocks.start).not.toHaveBeenCalled();
});
