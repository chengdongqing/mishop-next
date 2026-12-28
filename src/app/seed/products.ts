import type { Transaction } from "@/infrastructure/database";
import {
  productCategoriesData,
  productLabelRelationsData,
  productLabelsData,
  productsData,
  productSkusData,
} from "@/lib/placeholder-data";
import {
  productCategories,
  productLabelRelations,
  productLabels,
  products,
  productSkus,
} from "@/lib/schema";

export async function seedProducts(db: Transaction) {
  await db.insert(products).values(
    productsData.map((product, index) => ({
      ...product,
      categoryId: product.categoryId!,
      price: product.price.toString(),
      originalPrice: product.originalPrice?.toString(),
      sortNo: index + 1,
      detailMode: product.slug === "xiaomi-15-ultra" ? ("dynamic" as const) : ("static" as const),
      detailTemplate: product.slug === "xiaomi-15-ultra" ? "legacy-ultra" : null,
    })),
  );
}

export async function seedProductSkus(db: Transaction) {
  await db.insert(productSkus).values(
    productSkusData.map((sku) => ({
      ...sku,
      price: sku.price.toString(),
      stocks: 100,
      originalPrice: sku.originalPrice?.toString(),
    })),
  );
}

export async function seedProductCategories(db: Transaction) {
  const values = productCategoriesData.reduce(
    (
      acc: {
        id: number;
        name: string;
        pictureUrl?: string;
        parentId?: number;
        sortNo: number;
      }[],
      category,
      index,
    ) => {
      acc.push({
        id: category.id,
        name: category.name,
        pictureUrl: category.pictureUrl,
        sortNo: index + 1,
      });
      category.children?.forEach((child, childIndex) => {
        acc.push({
          id: child.id,
          name: child.name,
          pictureUrl: child.pictureUrl,
          parentId: category.id,
          sortNo: childIndex + 1,
        });
      });
      return acc;
    },
    [],
  );
  await db.insert(productCategories).values(values);
}

export async function seedProductLabels(db: Transaction) {
  await db
    .insert(productLabels)
    .values(productLabelsData.map((label) => ({ ...label, sortNo: label.id })));
}

export async function seedProductLabelRelations(db: Transaction) {
  await db.insert(productLabelRelations).values(productLabelRelationsData);
}
