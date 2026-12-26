import { expect, it, vi } from "vite-plus/test";
import { restoreCompatiblePreviewFields } from "./restore-preview-fields";
import type { IFormGroup, IFormItem } from "@pod/types/preview";
import type { IArtworkLayer } from "@pod/types/artwork";
const item = (
  key: string,
  value: unknown,
  type: IFormItem["type"] = "input",
  extra: Partial<IFormItem> = {},
): IFormItem => ({ key, value, type, updateLayer: vi.fn(), ...extra });
const group = (children: IFormItem[], touched: string[] = []): IFormGroup => ({
  key: "art1-layer9",
  layerId: 9,
  layer_id: 9,
  required: false,
  children,
  layer: {
    type: "text",
    __cached_form_items: Object.fromEntries(touched.map((key) => [key, true])),
  } as unknown as IArtworkLayer,
});
it("replays user-entered compatible values through real field callbacks, leaves changed and untouched defaults alone", async () => {
  const before = group(
    [
      item("text", "My text"),
      item("new-rule", "old", "input", { input: { limit: 99 } }),
      item("untouched", "old default"),
    ],
    ["text", "new-rule"],
  );
  const after = group([
    item("text", "new default"),
    item("new-rule", "new", "input", { input: { limit: 5 } }),
    item("untouched", "new default"),
  ]);
  const changed = await restoreCompatiblePreviewFields([before], [after]);
  expect(changed.has(after.key)).toBe(true);
  expect(after.children.map((i) => i.value)).toEqual(["My text", "new", "new default"]);
  expect(after.children[0].updateLayer).toHaveBeenCalledWith("My text");
  expect(after.children[1].updateLayer).not.toHaveBeenCalled();
  expect(after.children[2].updateLayer).not.toHaveBeenCalled();
});
it("reuses the actual current selected resource by ID and skips a removed resource", async () => {
  const old = { id: 2, name: "old" },
    current = { id: 2, name: "new" };
  const before = group(
    [
      item("ok", 2, "select", { select: { options: [old] as never } }),
      item("removed", 5, "select", { select: { options: [{ id: 5 }] as never } }),
    ],
    ["ok", "removed"],
  );
  const after = group([
    item("ok", 1, "select", { select: { options: [current] as never } }),
    item("removed", 1, "select", { select: { options: [{ id: 1 }] as never } }),
  ]);
  await restoreCompatiblePreviewFields([before], [after]);
  expect(after.children[0].updateLayer).toHaveBeenCalledWith(current);
  expect(after.children[1].updateLayer).not.toHaveBeenCalled();
});
