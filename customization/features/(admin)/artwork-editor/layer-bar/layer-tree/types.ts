import { IArtworkLayer } from "@pod/types/artwork";

export type TreeLayer = Pick<
  IArtworkLayer,
  "id" | "layer_id" | "type" | "title" | "pid" | "selectable" | "visible" | "collapsed" | "url"
>;

export interface TreeItem {
  id: number;
  layer: TreeLayer;
  isGroup?: boolean;
  children: TreeItem[];
}

export type TreeItems = TreeItem[];

export interface FlattenedItem extends TreeItem {
  parentId: number | null;
  depth: number;
  index: number;
}
