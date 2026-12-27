export interface Tree {
  id: number;
  name: string;
  children?: Tree[];
  isLeaf?: boolean;
}

/**
 * 根据关键词过滤树
 *
 * @param treeData 数据源
 * @param keyword 关键词
 */
export function filterTreeData(treeData: Tree[], keyword: string): Tree[] {
  const query = keyword.replace(" ", "").toLowerCase();
  function filterNode(node: Tree): Tree | null {
    const matches = node.name.replace(" ", "").toLowerCase().includes(query);
    const children = node.children?.map(filterNode).filter((child) => child !== null);
    if (matches) return children ? { ...node, children, isLeaf: !children.length } : { ...node };
    return children?.length ? { ...node, children } : null;
  }

  return treeData.map(filterNode).filter((node) => node !== null);
}

/**
 * 递归获取整个树所有的id
 *
 * @param treeData 数据源
 */
export function getAllTreeIds(treeData: Tree[]): number[] {
  const ids: number[] = [];

  function collectIds(node: Tree) {
    ids.push(node.id);
    node.children?.forEach(collectIds);
  }

  treeData.forEach(collectIds);

  return ids;
}

/**
 * 更新树的数据源
 *
 * @param treeData 数据源
 * @param id 要更新的节点id
 * @param children 要更新的子节点数据
 */
export function updateTreeData<T extends Tree & { children?: T[] }>(
  treeData: T[],
  id: number,
  children: NoInfer<T>[],
): T[] {
  return treeData.map((node) => {
    if (node.id === id) {
      return {
        ...node,
        children,
        isLeaf: children.length === 0,
      };
    }

    if (node.children) {
      return {
        ...node,
        children: updateTreeData(node.children, id, children),
      };
    }
    return node;
  });
}

interface OptionType {
  label?: string;
  value?: number;
  children?: OptionType[];
}

/**
 * 根据值查询树中对应的item
 *
 * @param data 数据源
 * @param value 值
 */
export function findTreeItemByValue(data: OptionType[], value: number): OptionType | null {
  for (const item of data) {
    if (item.value === value) {
      return item;
    }
    if (item.children) {
      const result = findTreeItemByValue(item.children, value);
      if (result) {
        return result;
      }
    }
  }
  return null;
}
