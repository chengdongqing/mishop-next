/** Bounded, immutable controlled editor history. It owns no DOM or document
 * state; clients can keep independent histories when changing editor tabs. */
export type CodeSelection = {
  start: number;
  end: number;
  direction: "forward" | "backward" | "none";
};
export type CodeEditMetadata = {
  before?: CodeSelection;
  after?: CodeSelection;
  group?: "typing" | "deleting";
  at?: number;
};
type Entry<T> = { before: T; after: T; group?: string; at?: number };
export type CodeHistory<T> = { past: Entry<T>[]; future: Entry<T>[] };
export const emptyCodeHistory = <T>(): CodeHistory<T> => ({ past: [], future: [] });
const MAX_HISTORY = 100;
const GROUP_WINDOW = 650;
export function recordCodeHistory<T>(
  history: CodeHistory<T>,
  before: T,
  after: T,
  options: {
    equal: (a: T, b: T) => boolean;
    canMerge?: (a: T, b: T) => boolean;
    group?: string;
    at?: number;
  },
): CodeHistory<T> {
  if (options.equal(before, after)) return history;
  const last = history.past.at(-1);
  const group = options.group,
    at = options.at;
  if (
    last &&
    !history.future.length &&
    group &&
    last.group === group &&
    at !== undefined &&
    last.at !== undefined &&
    at >= last.at &&
    at - last.at <= GROUP_WINDOW &&
    options.equal(last.after, before) &&
    (options.canMerge?.(last.after, before) ?? true)
  ) {
    return { past: [...history.past.slice(0, -1), { ...last, after, at }], future: [] };
  }
  return { past: [...history.past, { before, after, group, at }].slice(-MAX_HISTORY), future: [] };
}
export function moveCodeHistory<T>(history: CodeHistory<T>, direction: "undo" | "redo") {
  const from = direction === "undo" ? history.past : history.future;
  const entry = from.at(-1);
  if (!entry) return;
  return direction === "undo"
    ? {
        history: { past: history.past.slice(0, -1), future: [...history.future, entry] },
        value: entry.before,
      }
    : {
        history: {
          past: [...history.past, { ...entry, group: undefined, at: undefined }],
          future: history.future.slice(0, -1),
        },
        value: entry.after,
      };
}
