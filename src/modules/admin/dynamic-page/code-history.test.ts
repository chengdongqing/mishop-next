import { expect, it } from "vite-plus/test";
import {
  createDynamicCodeWorkspace,
  updateDynamicCodeWorkspace,
  moveDynamicCodeWorkspace,
} from "./code-history";
import type { DynamicPageDraft } from "./drafts";
const initial: DynamicPageDraft = {
  name: "Name",
  format: "tsx",
  source: "a",
  customCss: "x",
  tailwind: true,
};
const caret = (at: number) => ({ start: at, end: at, direction: "none" as const });
it("groups adjacent typing, records atomic format/import and keeps source/CSS history independent", () => {
  let state = createDynamicCodeWorkspace(initial);
  state = updateDynamicCodeWorkspace(
    state,
    { source: "ab" },
    { tab: "source", before: caret(1), after: caret(2), group: "typing", at: 100 },
  );
  state = updateDynamicCodeWorkspace(
    state,
    { source: "abc" },
    { tab: "source", before: caret(2), after: caret(3), group: "typing", at: 150 },
  );
  expect(state.source.past).toHaveLength(1);
  state = updateDynamicCodeWorkspace(state, { source: "ABC" }); // format
  expect(state.source.past).toHaveLength(2);
  state = updateDynamicCodeWorkspace(state, { customCss: "y" }); // CSS paste
  state = updateDynamicCodeWorkspace(state, {
    format: "html",
    source: "<b>ABC</b>",
    customCss: "z",
  }); // import both
  expect(state.source.past).toHaveLength(3);
  expect(state.css.past).toHaveLength(2);
  state = moveDynamicCodeWorkspace(state, "source", "undo");
  expect(state.draft).toMatchObject({ source: "ABC", format: "tsx", customCss: "z" });
  state = moveDynamicCodeWorkspace(state, "css", "undo");
  expect(state.draft).toMatchObject({ source: "ABC", format: "tsx", customCss: "y" });
  state = moveDynamicCodeWorkspace(state, "source", "undo");
  expect(state.draft.source).toBe("abc");
  state = moveDynamicCodeWorkspace(state, "source", "undo");
  expect(state.draft.source).toBe("a");
  expect(state.selection?.range).toEqual(caret(1));
  expect(state.source.past).toHaveLength(0);
  expect(moveDynamicCodeWorkspace(state, "source", "undo")).toBe(state);
  state = moveDynamicCodeWorkspace(state, "source", "redo");
  expect(state.draft.source).toBe("abc");
  expect(state.selection?.range).toEqual(caret(3));
  state = updateDynamicCodeWorkspace(state, { source: "new" });
  expect(state.source.future).toHaveLength(0);
  expect(state.css.future).toHaveLength(1);
});
it("does not group typing after a caret move or after undo and keeps history bounded", () => {
  let state = createDynamicCodeWorkspace(initial);
  state = updateDynamicCodeWorkspace(
    state,
    { source: "ab" },
    { tab: "source", before: caret(1), after: caret(2), group: "typing", at: 100 },
  );
  state = updateDynamicCodeWorkspace(
    state,
    { source: "xab" },
    { tab: "source", before: caret(0), after: caret(1), group: "typing", at: 110 },
  );
  expect(state.source.past).toHaveLength(2);
  for (let n = 0; n < 110; n++) state = updateDynamicCodeWorkspace(state, { customCss: String(n) });
  expect(state.css.past).toHaveLength(100);
});
