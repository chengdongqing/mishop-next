import { describe, expect, it, vi } from "vite-plus/test";
import { revalidatePath } from "next/cache";
import { revalidateProductPresentation, revalidateProductReviews } from "./product-revalidation";
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
describe("event-only product cache invalidation", () => {
  it("catalog change invalidates presentation/specs/buy/review path patterns across locales and aliases", () => {
    vi.mocked(revalidatePath).mockClear();
    revalidateProductPresentation();
    expect(vi.mocked(revalidatePath).mock.calls).toEqual([
      ["/[locale]/products/[id]/(details)", "page"],
      ["/[locale]/products/[id]/specs", "page"],
      ["/[locale]/products/[id]/buy", "page"],
      ["/[locale]/products/[id]/reviews", "page"],
    ]);
  });
  it("review-only change invalidates just reviews, not presentation or buy", () => {
    vi.mocked(revalidatePath).mockClear();
    revalidateProductReviews();
    expect(vi.mocked(revalidatePath).mock.calls).toEqual([
      ["/[locale]/products/[id]/reviews", "page"],
    ]);
  });
});
