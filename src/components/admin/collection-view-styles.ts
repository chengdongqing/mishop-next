/** Shared grid card layout for product and customer collections. */
export const collectionViewClasses = {
  grid: "grid grid-cols-[repeat(auto-fill,minmax(min(100%,215px),1fr))] gap-[16px]",
  card: "flex min-w-0 flex-col rounded-[12px] border border-[var(--admin-border,#e5e5e5)] bg-[var(--admin-surface,#fff)] hover:border-[var(--admin-highlight-border,#fed7aa)] focus-within:border-[var(--admin-highlight-border,#fed7aa)]",
  cardBody: "flex-1 p-[14px]",
  cardActions: "border-t border-[var(--admin-border,#e5e5e5)] p-[10px]",
  cardImage: "block px-[8px] pt-[8px] pb-0",
} as const;

export const collectionListClasses = {
  toolbar: "flex min-w-0 flex-wrap items-center gap-3",
  table: "w-full table-fixed text-center text-sm tabular-nums",
  heading: "text-xs text-neutral-600",
  pagination: "mt-5 flex justify-end border-t border-[var(--admin-border,#e5e5e5)] pt-[14px]",
} as const;
