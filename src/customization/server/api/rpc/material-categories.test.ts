import { defaultSurface } from "material-lattice";
import { expect, it, vi } from "vite-plus/test";
import { defaultMaterialCategory } from "@pod/utils/artwork/material";
import { saveMaterialCategoryInState } from "./material-categories";
import { resourcePool } from "@pod/server/domain";
import type { State } from "@pod/server/seed";
vi.mock("@pod/server/store", () => ({ accessState: vi.fn() }));
it("creates editable categorized resources and exposes them to referenced designs", () => {
  const db: State = { nextId: 10, records: {} };
  const category = saveMaterialCategoryInState(db, defaultMaterialCategory());
  expect(category.list).toHaveLength(8);
  expect(new Set(category.list.map((x) => x.material?.depth)).size).toBeGreaterThan(4);
  const design = {
    id: 1,
    templates: [
      {
        layers: [
          {
            property: {
              individuation_text: {
                inputMaterialChangeOn: true,
                materialSelectCategory: { value: category.id, selectID: category.list[0].id },
              },
            },
          },
        ],
      },
    ],
  };
  db.records.custom_template = [design];
  const pool = resourcePool(db, design);
  expect(pool[0].list).toHaveLength(8);
  expect(pool[0].category_type).toBe("material_category");
  const edit = {
    id: category.id,
    name: "Wallet finish",
    type: "1" as const,
    showThumbnails: true,
    items: category.list.map((x) => ({ id: x.id, name: x.name, material: x.material! })),
  };
  edit.items[1].material.roughness = 37;
  const updated = saveMaterialCategoryInState(db, edit);
  expect(updated.list[1].material?.roughness).toBe(37);
  expect(updated.list[1].id).toBe(category.list[1].id);
  expect(() => saveMaterialCategoryInState(db, { ...edit, items: edit.items.slice(1) })).toThrow(
    "默认选项",
  );
  expect(() =>
    saveMaterialCategoryInState(db, { ...edit, items: [{ ...edit.items[0], id: 999 }] }),
  ).toThrow("无效");
});

it("persists a free material independently of the eight built-in presets", () => {
  const db: State = { nextId: 10, records: {} };
  const seed = defaultMaterialCategory();
  const category = saveMaterialCategoryInState(db, {
    ...seed,
    items: [
      ...seed.items,
      {
        name: "Custom",
        material: {
          finish: "custom",
          color: "#123456",
          intensity: 91,
          depth: -65,
          texture: 30,
          roughness: 40,
          metallic: 72,
          iridescence: 19,
        },
      },
    ],
  });
  expect(category.list).toHaveLength(9);
  expect(category.list[8].material).toMatchObject({
    finish: "custom",
    depth: -65,
    metallic: 72,
    iridescence: 19,
  });
  expect(category.list.slice(0, 8).map((item) => item.material!.finish)).toEqual(
    seed.items.map((item) => item.material.finish),
  );
});

it("validates and saves an advanced PBR resource with an authorized local texture", () => {
  const state: State = {
    nextId: 100,
    records: {
      media: [{ id: 2, key: "approved-texture", mime: "image/png", upload_scope: "admin" }],
    },
  };
  const base = defaultMaterialCategory();
  const pbr = {
    name: "Stone",
    material: {
      finish: "custom" as const,
      color: "#aabbcc",
      depth: 23,
      intensity: 100,
      texture: 60,
      roughness: 75,
      metallic: 0,
      iridescence: 0,
      surface: {
        ...defaultSurface(),
        pattern: "stone" as const,
        maps: { baseColor: "/api/customization/media/approved-texture" },
      },
    },
  };
  const saved = saveMaterialCategoryInState(state, { ...base, items: [pbr] });
  expect(saved.list[0].material?.surface?.maps.baseColor).toBe(
    "/api/customization/media/approved-texture",
  );
  expect(() =>
    saveMaterialCategoryInState(state, {
      ...base,
      name: "bad",
      items: [
        {
          ...pbr,
          material: {
            ...pbr.material,
            surface: {
              ...pbr.material.surface,
              maps: { baseColor: "https://outside.invalid/map.png" },
            },
          },
        },
      ],
    }),
  ).toThrow();
});
