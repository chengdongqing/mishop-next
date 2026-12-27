import "server-only";
import { revalidatePath } from "next/cache";

// These path patterns cover all four locales and both numeric IDs and slug
// aliases, including previously cached 404s. Next only regenerates on the next
// request of each invalidated route; it does not rebuild the entire catalog.
export function revalidateProductPresentation() {
  revalidatePath("/[locale]/products/[id]/(details)", "page");
  revalidatePath("/[locale]/products/[id]/specs", "page");
  revalidatePath("/[locale]/products/[id]/buy", "page");
  revalidateProductReviews();
}

export function revalidateProductReviews() {
  // A direct path would miss case-insensitive MySQL slug and numeric aliases.
  // One pattern covers every alias without relying on a permanently cached count.
  revalidatePath("/[locale]/products/[id]/reviews", "page");
}
