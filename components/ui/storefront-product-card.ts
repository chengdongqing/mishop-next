import clsx from "clsx";
import styles from "./storefront-product-card.module.css";

const grid =
  "grid items-stretch gap-[var(--grid-gap)] max-[700px]:grid-cols-[repeat(auto-fill,minmax(min(100%,150px),1fr))] max-[700px]:gap-2.5";

/** Shared static visual structure; the CSS module retains only behavior-sensitive selectors. */
export const productCardStyles = {
  grid: clsx(grid, "grid-cols-[repeat(auto-fill,minmax(min(100%,200px),1fr))]"),
  searchGrid: clsx(grid, "grid-cols-[repeat(auto-fill,minmax(min(100%,208px),1fr))]"),
  card: clsx(styles.card, "flex min-w-0 flex-col overflow-hidden p-3 text-start max-[700px]:p-2.5"),
  recommendCard: styles.recommendCard,
  recommendCarousel: styles.recommendCarousel,
  cardLink: clsx(styles.cardLink, "flex min-w-0 flex-1 flex-col"),
  imageFrame:
    "relative mb-[13px] aspect-square w-full min-w-0 flex-none overflow-hidden rounded-lg bg-white [--image-pad:12px] max-[700px]:mb-2.5 max-[700px]:[--image-pad:8px]",
  imageSlot: clsx(
    styles.imageSlot,
    "absolute inset-[var(--image-pad)] flex min-h-0 min-w-0 items-center justify-center",
  ),
  image: clsx(
    styles.image,
    "block h-auto max-h-full w-auto max-w-full min-h-0 min-w-0 flex-[0_1_auto] object-scale-down object-center transition-transform duration-[var(--duration-fast)]",
  ),
  title: clsx(
    styles.title,
    "m-0 line-clamp-2 min-h-[2.9em] text-[15px] leading-[1.45] font-semibold text-[var(--color-text-primary)] [overflow-wrap:anywhere]",
  ),
  variant: clsx(
    styles.variant,
    "mt-[3px] min-h-[1.35em] truncate text-[12px] leading-[1.35] text-[var(--color-text-secondary)]",
  ),
  prices: clsx(
    styles.prices,
    "mt-2 flex min-h-[1.75em] flex-wrap items-baseline justify-start gap-x-2 gap-y-1 text-start",
  ),
  currentPrice: "text-[19px] leading-[1.3] font-[650] text-[var(--action-text)]",
  previousPrice: "text-[12px] leading-[1.3] text-[var(--color-text-muted)]",
  meta: clsx(
    styles.meta,
    "mt-[5px] min-h-[1.4em] text-[12px] leading-[1.4] text-[var(--color-text-muted)]",
  ),
  footer: clsx(styles.footer, "mt-[13px] flex flex-col items-center gap-[5px]"),
  note: "m-0 text-center text-[12px] leading-[1.4] text-[var(--color-text-secondary)]",
  thumbnails: "mt-3 min-h-8 w-full items-center justify-center",
};
