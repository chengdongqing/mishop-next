import { beforeEach, expect, it, vi } from "vite-plus/test";
import * as actions from "../../../services/rpc-actions";
import {
  categoryList,
  categoryUpdate,
  categoryClone,
  removeResource,
} from "../../../services/resource-adapter";
import { fetchRelationResource, orderRelationResource } from "../../../services/common";
import { ResourceType } from "@pod/enums/resource";
const mock = vi.hoisted(() => ({ permission: vi.fn(), runDomain: vi.fn() }));
vi.mock("@pod/server/auth", () => ({ customizationPermission: mock.permission }));
vi.mock("next/headers", () => ({
  headers: async () =>
    new Headers({ host: "local.test", origin: "https://local.test", "x-forwarded-proto": "https" }),
}));
vi.mock("@pod/server/api/operations", () => ({ runDomain: mock.runDomain }));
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
it("actual category client uses numeric pagination and stable fixed-table operations", async () => {
  mock.runDomain
    .mockResolvedValueOnce({ rows: [{ id: 4, name: "Dogs" }], total: 1 })
    .mockResolvedValueOnce({ id: 4, name: "Pets" })
    .mockResolvedValueOnce({ id: 5, name: "Copy" })
    .mockResolvedValueOnce(true);
  expect(
    (await categoryList("clipart-categories", { page: 2, limit: 10, name: "Dog" }, 0)).data,
  ).toMatchObject({ total: 1, rows: [{ id: 4, name: "Dogs" }] });
  expect(mock.runDomain).toHaveBeenNthCalledWith(
    1,
    "custom_cli_part_category",
    "getList",
    { page: 2, limit: 10, orderBy: "id", orderType: "desc", name: "Dog", pid: 0 },
    true,
  );
  expect((await categoryUpdate("clipart-categories", { id: 4, name: "Pets" })).data).toMatchObject({
    id: 4,
    name: "Pets",
  });
  expect(mock.runDomain).toHaveBeenNthCalledWith(
    2,
    "custom_cli_part_category",
    "update",
    { id: 4, name: "Pets" },
    true,
  );
  expect((await categoryClone("clipart-categories", 4)).data).toMatchObject({ id: 5 });
  expect((await removeResource("clipart-categories", 4)).data).toBe(true);
});
it("actual relation client passes typed resource ids and validates reorder; rejects malformed and unauthorized operations", async () => {
  mock.runDomain.mockResolvedValueOnce({ rows: [], total: 0 }).mockResolvedValueOnce(true);
  // The renderer preserves its established enum; server never accepts an arbitrary table.
  const type = "image" as ResourceType;
  expect((await fetchRelationResource(type, 7)).data).toMatchObject({ total: 0 });
  expect(mock.runDomain).toHaveBeenNthCalledWith(
    1,
    "custom_resource_relation",
    "getList",
    { page: 1, limit: 500, orderBy: "id", orderType: "desc", type: "image", relation_id: 7 },
    true,
  );
  expect((await orderRelationResource("8,7")).data).toBe(true);
  expect(mock.runDomain).toHaveBeenNthCalledWith(
    2,
    "custom_resource_relation",
    "order",
    { ids: "8,7" },
    true,
  );
  mock.runDomain.mockClear();
  expect(await actions.orderRelations([7, 7])).toMatchObject({
    ok: false,
    error: { code: "BAD_REQUEST" },
  });
  expect(await actions.listRelations({ categoryId: 0 })).toMatchObject({
    ok: false,
    error: { code: "BAD_REQUEST" },
  });
  mock.permission.mockResolvedValue("reader");
  expect(await actions.updateRelation(7, { name: "Changed" })).toMatchObject({
    ok: false,
    error: { code: "FORBIDDEN" },
  });
  expect(mock.runDomain).not.toHaveBeenCalled();
});

it("accepts original-image hover only for the three-state resource categories", async () => {
  mock.runDomain.mockResolvedValue({ id: 4, name: "Fixture" });
  const settings = { switch: "2", showThumbnails: "1" };
  for (const [table, action, update] of [
    ["custom_cli_part_category", actions.createClipartCategories, actions.updateClipartCategories],
    [
      "custom_additional_products",
      actions.createAdditionalProducts,
      actions.updateAdditionalProducts,
    ],
    ["custom_map_styles", actions.createMapStyles, actions.updateMapStyles],
  ] as const) {
    expect(await action({ name: "Fixture", settings })).toMatchObject({ ok: true });
    expect(mock.runDomain).toHaveBeenLastCalledWith(
      table,
      "create",
      { name: "Fixture", json: settings },
      true,
    );
    expect(await update(4, { settings })).toMatchObject({ ok: true });
    expect(mock.runDomain).toHaveBeenLastCalledWith(
      table,
      "update",
      { id: 4, json: settings },
      true,
    );
  }
  mock.runDomain.mockClear();
  for (const action of [
    actions.createColorCategories,
    actions.createFontCategories,
    actions.createMulticolorCategories,
    actions.createAdditionalOptions,
  ]) {
    expect(await action({ name: "Fixture", settings })).toMatchObject({
      ok: false,
      error: { code: "BAD_REQUEST" },
    });
  }
  expect(
    await actions.createMapStyles({ name: "Fixture", settings: { showThumbnails: "2" } }),
  ).toMatchObject({
    ok: false,
    error: { code: "BAD_REQUEST" },
  });
  expect(mock.runDomain).not.toHaveBeenCalled();
});
