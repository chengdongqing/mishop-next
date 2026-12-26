/** Shared right-side panels remain ordinary UI; canvas and drag transforms stay inline. */
export const editorSideClasses = {
  bar: "absolute! end-0 top-0 w-[25vw] h-full bg-[var(--editor-subtle)] text-[color:var(--editor-text)] shadow-[-1px_0_0_var(--editor-border)] rtl:shadow-[1px_0_0_var(--editor-border)] transition-all duration-[200ms] z-[901]",
  toggle:
    "absolute! start-0 top-1/2 h-[35px] leading-[35px] px-[10px] rounded-t-[10px] [transform-origin:left_bottom] [transform:rotate(-90deg)] rtl:[transform-origin:right_bottom] rtl:[transform:rotate(90deg)] bg-[var(--editor-surface)] text-[color:var(--editor-action)] cursor-pointer hover:opacity-80",
  wrapper: "h-full overflow-hidden flex flex-col p-[16px]",
  remark: "text-[color:var(--editor-muted)] text-[12px] italic my-[16px]",
  panel: "flex-1 flex flex-col overflow-hidden",
} as const;
