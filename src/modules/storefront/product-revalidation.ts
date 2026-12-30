import "server-only";
import { revalidatePath } from "next/cache";

// These path patterns cover all four locales and both numeric IDs and slug
// aliases, including cached 404s. Next only regenerates on the next
// request of each invalidated route; it does not rebuild the entire catalog.
export function revalidateProductPresentation() {
  // A layout tag covers all child routes including nested route groups.
  revalidatePath("/[locale]/products/[id]", "layout");
}

export function revalidateProductReviews() {
  // A direct path would miss case-insensitive MySQL slug and numeric aliases.
  // One pattern covers every alias without relying on a permanently cached count.
  // Next's implicit route tags include the physical route groups; retain the
  // normalized pattern too for both forms of the framework's route metadata.
  revalidatePath("/[locale]/products/[id]/(details)/reviews", "page");
  revalidatePath("/[locale]/products/[id]/reviews", "page");
}
