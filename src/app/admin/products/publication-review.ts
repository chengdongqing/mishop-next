"use server";

import { readPublicationReview } from "@/modules/admin/publish";

export async function reviewProduct(productId: number) {
  return readPublicationReview(productId);
}
