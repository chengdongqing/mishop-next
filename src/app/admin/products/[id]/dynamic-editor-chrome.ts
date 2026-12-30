/** Shared geometry for the real code workspace and its entry skeleton. */
export const dynamicEditorChrome = {
  workspace:
    "relative flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto px-2 lg:grid lg:grid-cols-[minmax(340px,2fr)_minmax(0,3fr)] lg:overflow-hidden",
  pane: "flex min-h-0 min-w-0 flex-col overflow-hidden bg-[var(--editor-surface)] text-[var(--editor-text)]",
  metadata: "shrink-0 bg-[var(--editor-surface)] px-4 pt-4 pb-1",
  sourceTools:
    "flex h-10 shrink-0 items-center justify-end gap-2 overflow-x-auto whitespace-nowrap bg-[var(--editor-surface)] px-4",
  previewTools:
    "flex h-10 shrink-0 items-center justify-between gap-2 border-b border-[var(--editor-border)] bg-[var(--editor-surface)] px-4",
  footer:
    "shrink-0 border-t border-[var(--editor-border)] bg-[var(--editor-subtle)] px-4 py-1 text-xs text-[var(--editor-muted)]",
} as const;
