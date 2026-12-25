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
  function filterNode(node: Tree): Tree | null {
    // 如果节点名称包含关键词，则该节点及其所有子节点都保留
    if (node.name.replace(" ", "").toLowerCase().includes(keyword.replace(" ", "").toLowerCase())) {
      // 如果节点没有子节点，则直接返回该节点（不能直接递归，会陷入回调地狱）,否则递归处理子节点
      if (!node.children) {
        return {
          ...node,
        };
      } else {
        return {
          ...node,
          isLeaf: node.children.map(filterNode).filter((child) => child !== null).length === 0,
          children: node.children.map(filterNode).filter((child) => child !== null) as Tree[],
        };
      }
    } else {
      // 否则，仅保留匹配的子节点
      const filteredChildren = node.children?.map(filterNode).filter((child) => child !== null);
      if (filteredChildren && filteredChildren.length > 0) {
        return {
          ...node,
          children: filteredChildren as Tree[],
        };
      } else {
        return null;
      }
    }
  }

  return treeData.map(filterNode).filter((node) => node !== null) as Tree[];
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
export function updateTreeData(treeData: Tree[], id: number, children: Tree[]) {
  return treeData.map((node): Tree => {
    if (node.id === id) {
      return {
        ...node,
        children,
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
