import { useMemo } from "react";
import type { TreeItem, TreeLayer } from "./types";

export default function useLayerTree(layers: TreeLayer[]) {
  return useMemo(() => {
    const nodes = new Map<number, TreeItem>();
    const roots: TreeItem[] = [];

    // 初始化所有层级的 TreeItem 并存入哈希表
    layers.forEach((layer) => {
      const treeItem: TreeItem = {
        layer,
        id: layer.layer_id,
        isGroup: layer.type === "group",
        children: [],
      };
      nodes.set(layer.layer_id, treeItem);
    });

    // 构建树结构
    layers.forEach((layer) => {
      const treeItem = nodes.get(layer.layer_id)!;

      if (layer.pid === 0) {
        roots.push(treeItem);
      } else {
        const parent = nodes.get(layer.pid);
        parent?.children.push(treeItem);
      }
    });

    return roots;
  }, [layers, layers.length]);
}
