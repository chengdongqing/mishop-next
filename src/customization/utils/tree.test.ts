import { expect, it } from "vite-plus/test";
import { filterTreeData, updateTreeData } from "./tree";

type FixtureNode = {
  id: number;
  name: string;
  tag: string;
  isLeaf: boolean;
  children?: FixtureNode[];
};

it("marks a nested empty child as a leaf without mutating other branches", () => {
  const child = { id: 2, name: "Child", isLeaf: false, tag: "child" };
  const other = { id: 3, name: "Other", isLeaf: true, tag: "other" };
  const tree: FixtureNode[] = [
    { id: 1, name: "Root", isLeaf: false, tag: "root", children: [child, other] },
  ];
  const next = updateTreeData(tree, 2, []);
  expect(next[0].children?.[0]).toEqual({ ...child, isLeaf: true, children: [] });
  expect(child.isLeaf).toBe(false);
  expect(next[0].children?.[1]).toBe(other);
  const newChild = { id: 4, name: "New", isLeaf: true, tag: "new" };
  expect(updateTreeData(next, 2, [newChild])[0].children?.[0]).toEqual({
    ...child,
    children: [newChild],
    isLeaf: false,
  });
});

it("filters a deep matching branch in one pass and retains its ancestors", () => {
  const leaf = { id: 3, name: "Match item" };
  const hidden = { id: 4, name: "Other" };
  const branch = { id: 2, name: "Match branch", children: [leaf, hidden] };
  const root = { id: 1, name: "Root", children: [branch] };
  expect(filterTreeData([root], "match")).toEqual([
    { ...root, children: [{ ...branch, children: [leaf], isLeaf: false }] },
  ]);
  expect(branch.children).toEqual([leaf, hidden]);
});
