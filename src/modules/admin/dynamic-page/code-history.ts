import {
  emptyCodeHistory,
  recordCodeHistory,
  moveCodeHistory,
  type CodeHistory,
  type CodeSelection,
  type CodeEditMetadata,
} from "@/components/ui/code-editor/history";
import type { DynamicPageDraft } from "./drafts";
export type DynamicCodeTab = "source" | "css";
type SourceSnapshot = {
  value: string;
  format: DynamicPageDraft["format"];
  selection?: CodeSelection;
};
type CssSnapshot = { value: string; selection?: CodeSelection };
export type DynamicCodeWorkspace = {
  draft: DynamicPageDraft;
  source: CodeHistory<SourceSnapshot>;
  css: CodeHistory<CssSnapshot>;
  selection?: { tab: DynamicCodeTab; range: CodeSelection } | undefined;
};
export const createDynamicCodeWorkspace = (draft: DynamicPageDraft): DynamicCodeWorkspace => ({
  draft,
  source: emptyCodeHistory(),
  css: emptyCodeHistory(),
});
function adjacent(a: { selection?: CodeSelection }, b: { selection?: CodeSelection }) {
  return (
    !!a.selection &&
    !!b.selection &&
    a.selection.start === b.selection.start &&
    a.selection.end === b.selection.end
  );
}
function selectionForChange(from: string, to: string, selection?: CodeSelection): CodeSelection {
  if (selection) return selection;
  let at = 0;
  while (at < from.length && at < to.length && from[at] === to[at]) at++;
  return { start: at, end: at, direction: "none" };
}
export function updateDynamicCodeWorkspace(
  previous: DynamicCodeWorkspace,
  patch: Partial<DynamicPageDraft>,
  edit?: CodeEditMetadata & { tab: DynamicCodeTab },
): DynamicCodeWorkspace {
  const before = previous.draft,
    draft = { ...before, ...patch };
  const sourceEdit = edit?.tab === "source" ? edit : undefined;
  const cssEdit = edit?.tab === "css" ? edit : undefined;
  const source = recordCodeHistory(
    previous.source,
    { value: before.source, format: before.format, selection: sourceEdit?.before },
    { value: draft.source, format: draft.format, selection: sourceEdit?.after },
    {
      equal: (a, b) => a.value === b.value && a.format === b.format,
      canMerge: adjacent,
      group: sourceEdit?.group,
      at: sourceEdit?.at,
    },
  );
  const css = recordCodeHistory(
    previous.css,
    { value: before.customCss, selection: cssEdit?.before },
    { value: draft.customCss, selection: cssEdit?.after },
    {
      equal: (a, b) => a.value === b.value,
      canMerge: adjacent,
      group: cssEdit?.group,
      at: cssEdit?.at,
    },
  );
  return { ...previous, draft, source, css, selection: undefined };
}
export function moveDynamicCodeWorkspace(
  previous: DynamicCodeWorkspace,
  tab: DynamicCodeTab,
  direction: "undo" | "redo",
): DynamicCodeWorkspace {
  if (tab === "source") {
    const step = moveCodeHistory(previous.source, direction);
    if (!step) return previous;
    return {
      ...previous,
      source: step.history,
      draft: { ...previous.draft, source: step.value.value, format: step.value.format },
      selection: {
        tab,
        range: selectionForChange(previous.draft.source, step.value.value, step.value.selection),
      },
    };
  }
  const step = moveCodeHistory(previous.css, direction);
  if (!step) return previous;
  return {
    ...previous,
    css: step.history,
    draft: { ...previous.draft, customCss: step.value.value },
    selection: {
      tab,
      range: selectionForChange(previous.draft.customCss, step.value.value, step.value.selection),
    },
  };
}
