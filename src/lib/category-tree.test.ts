import { expect, it } from "vite-plus/test";
import { categoryOptions, categoryPath, categoryDescendantIds } from "./category-tree";

it("builds real nested IDs, restores deep selected paths and matches parent descendant products", () => {
  const rows = [
    { id: 1, parentId: 0, name: "Phone" },
    { id: 2, parentId: 1, name: "Brand" },
    { id: 3, parentId: 2, name: "Model" },
    { id: 4, parentId: 0, name: "Other" },
    { id: 5, parentId: 77, name: "Orphan" },
  ];
  const options = categoryOptions(rows);
  expect(options[0]).toEqual({
    value: 1,
    label: "Phone",
    children: [{ value: 2, label: "Brand", children: [{ value: 3, label: "Model" }] }],
  });
  expect(categoryPath(options, 3)).toEqual([1, 2, 3]);
  expect(categoryPath(options, 5)).toEqual([5]);
  expect(categoryPath(options, 99)).toEqual([]);
  expect(categoryDescendantIds(rows, 1)).toEqual([1, 2, 3]);
  expect(categoryDescendantIds(rows, 2)).toEqual([2, 3]);
  expect(categoryDescendantIds(rows, 3)).toEqual([3]);
  expect(categoryDescendantIds(rows, 4)).toEqual([4]);
  expect(categoryDescendantIds(rows, 77)).toEqual([77, 5]);
});

it("terminates on historical or imported cycles and duplicate IDs", () => {
  const rows = [
    { id: 8, parentId: 9, name: "Cycle A" },
    { id: 9, parentId: 8, name: "Cycle B" },
    { id: 10, parentId: 8, name: "Nested" },
    { id: 9, parentId: 8, name: "Duplicate" },
    { id: 0, parentId: 0, name: "Invalid" },
  ];
  const options = categoryOptions(rows);
  expect(options.map((option) => option.value)).toEqual([8, 9, 10]);
  expect(categoryPath(options, 9)).toEqual([9]);
  expect(categoryDescendantIds(rows, 8)).toEqual([8, 9, 10]);
});
