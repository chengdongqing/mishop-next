import { beforeEach, expect, it, vi } from "vite-plus/test";
import { accessState, getMedia, putMedia } from "./store";
const { execute, tx, poolExecute } = vi.hoisted(() => ({
  execute: vi.fn(),
  tx: {
    query: vi.fn(),
    beginTransaction: vi.fn(),
    commit: vi.fn(),
    rollback: vi.fn(),
    release: vi.fn(),
  },
  poolExecute: vi.fn(),
}));
vi.mock("server-only", () => ({}));
vi.mock("@/infrastructure/database", () => ({
  getDatabase: () => ({
    $client: { getConnection: async () => ({ ...tx, execute }), execute: poolExecute },
  }),
}));
beforeEach(() => {
  vi.clearAllMocks();
  execute.mockReset();
  poolExecute.mockReset();
  tx.rollback.mockResolvedValue(undefined);
});
it("read transaction sees existing record, no write or auto migration", async () => {
  execute
    .mockResolvedValueOnce([[{ next_id: 20 }]])
    .mockResolvedValueOnce([
      [{ collection: "custom_template", id: 5, payload: { id: 5, title: "Existing" } }],
    ]);
  const result = await accessState(false, (state) => state.records.custom_template[0], [
    "custom_template",
  ]);
  expect(result.title).toBe("Existing");
  expect(execute).toHaveBeenCalledTimes(2);
  expect(execute.mock.calls[0][0]).not.toContain("FOR UPDATE");
  expect(tx.commit).toHaveBeenCalled();
  expect(tx.release).toHaveBeenCalled();
});
it("write locks global id counter and persists only changed rows", async () => {
  execute
    .mockResolvedValueOnce([[{ next_id: 20 }]])
    .mockResolvedValueOnce([
      [{ collection: "custom_template", id: 5, payload: { id: 5, title: "Existing" } }],
    ]);
  execute.mockResolvedValue([{}]);
  await accessState(
    true,
    (state) => {
      state.records.custom_template[0].title = "Updated";
      state.nextId = 21;
    },
    ["custom_template"],
  );
  expect(execute.mock.calls[0][0]).toContain("FOR UPDATE");
  expect(execute.mock.calls[2][0]).toContain("INSERT INTO customization_records");
  expect(execute.mock.calls[3]).toEqual([
    "UPDATE customization_meta SET next_id=? WHERE id=1",
    [21],
  ]);
  expect(tx.commit).toHaveBeenCalled();
});
it("missing migration or callback failure rolls back, never creates tables", async () => {
  execute.mockResolvedValueOnce([[]]);
  await expect(accessState(true, () => 0)).rejects.toThrow("migration 027");
  expect(execute).toHaveBeenCalledTimes(1);
  expect(tx.rollback).toHaveBeenCalled();
  expect(tx.release).toHaveBeenCalled();
});
it("binary storage uses only native media table and validates keys", async () => {
  await putMedia("synthetic-123", "image/png", Buffer.from([1, 2, 3]));
  expect(poolExecute.mock.calls[0][0]).toContain("INSERT INTO customization_media");
  poolExecute.mockResolvedValueOnce([[{ mime: "image/png", bytes: Buffer.from([1, 2, 3]) }]]);
  expect(await getMedia("synthetic-123")).toEqual({
    mime: "image/png",
    bytes: Buffer.from([1, 2, 3]),
  });
  expect(await getMedia("../invalid")).toBeUndefined();
});
