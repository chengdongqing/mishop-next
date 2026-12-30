import { seedTranslations, seedAttributeTranslations } from "./translations";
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
      translations: seedTranslations("products", {
        name: product.name,
        description: product.description,
      }),
      attributeTranslations: seedAttributeTranslations(product.id),
      staticDetails: product.staticDetails?.map((group) => ({
        ...group,
        translations: seedTranslations("static_details", { name: group.name }),
      })),
      price: product.price.toString(),
      originalPrice: product.originalPrice?.toString(),
      sortNo: index + 1,
      detailMode: "static" as const,
      detailTemplate: null,
    })),
  );
}

export async function seedProductSkus(db: Transaction) {
  await db.insert(productSkus).values(
    productSkusData.map((sku) => ({
      ...sku,
      price: sku.price.toString(),
      stocks: 100,
      translations: seedTranslations("product_skus", { name: sku.name }),
      originalPrice: sku.originalPrice?.toString(),
    })),
  );
}

export async function seedProductCategories(db: Transaction, demo = false) {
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
        pictureUrl: demo ? category.pictureUrl : undefined,
        sortNo: index + 1,
      });
      category.children?.forEach((child, childIndex) => {
        acc.push({
          id: child.id,
          name: child.name,
          pictureUrl: demo ? child.pictureUrl : undefined,
          parentId: category.id,
          sortNo: childIndex + 1,
        });
      });
      return acc;
    },
    [],
  );
  await db.insert(productCategories).values(
    values.map((row) => ({
      ...row,
      translations: seedTranslations("product_categories", { name: row.name }),
    })),
  );
}

export async function seedProductLabels(db: Transaction, demo = false) {
  await db.insert(productLabels).values(
    productLabelsData.map((label) => ({
      ...label,
      pictureUrl: demo ? label.pictureUrl : undefined,
      sortNo: label.id,
      translations: seedTranslations("product_labels", { name: label.name }),
    })),
  );
}

export async function seedProductLabelRelations(db: Transaction) {
  await db.insert(productLabelRelations).values(productLabelRelationsData);
}
