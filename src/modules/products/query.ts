import { ProductOrderBy } from "@/enums/product";
import { first, positiveNumber, pageNumber, type Query } from "@/lib/query";
export function productQuery(params: Query) {
  const categoryId = positiveNumber(params.categoryId);
  const subCategoryId = positiveNumber(params.subCategoryId);
  const size = 20;
  return {
    categoryId,
    subCategoryId,
    request: {
      categoryId: subCategoryId ?? categoryId,
      labelId: positiveNumber(params.labelId),
      keyword: first(params.q)?.trim().slice(0, 100),
      onlyAvailable: first(params.onlyAvailable) === "1",
      orderBy: Object.values(ProductOrderBy).find((value) => value === first(params.orderBy)),
      page: pageNumber(params.page, size),
      size,
    },
  };
}
