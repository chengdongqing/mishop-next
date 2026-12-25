import * as rpc from "./rpc-actions";
import {
  categoryList,
  categoryCreate,
  categoryUpdate,
  categoryGet,
  categoryClone,
  removeResource,
  pageParams,
} from "./resource-adapter";
import type { IResourceCategory, SimpleResourceCategory } from "@pod/types/resource";
import { requestRpc, type Page, type PageRequest } from "@pod/utils/request";
import type { PageResult } from "@pod/contracts/api/v1";
import { IProductSkuPrice } from "@pod/types/product";
export interface Product {
  id: number;
  title: string;
  image: string;
  is_sku: 0 | 1;
  sku_price: SkuPrice[];
}

export type SkuPrice = Pick<IProductSkuPrice, "id" | "price" | "image" | "sn"> & {
  product_sku_text?: string;
};

export function fetchProducts(params?: PageRequest & { name?: string }) {
  return requestRpc<PageResult<Product>, Page<Product>>(
    () => rpc.productSkuOptions({ query: pageParams(params) }),
    (v) => ({ rows: v.items, total: v.total }),
  );
}

const path = "additional-products";
export function fetchAdditionalCategories(data?: PageRequest & { name?: string }) {
  return categoryList<IResourceCategory>(path, data);
}
export function deleteAdditionalCategory(id: number) {
  return removeResource(path, id);
}
export function cloneAdditionalCategory(id: number) {
  return categoryClone<SimpleResourceCategory>(path, id);
}
export function createAdditionalCategory(data: Partial<SimpleResourceCategory>) {
  return categoryCreate<SimpleResourceCategory>(path, data);
}
export function modifyAdditionalCategory(data: Partial<SimpleResourceCategory>) {
  return categoryUpdate<SimpleResourceCategory>(path, data);
}
export function fetchAdditionalCategory(id: number) {
  return categoryGet<SimpleResourceCategory>(path, id);
}
