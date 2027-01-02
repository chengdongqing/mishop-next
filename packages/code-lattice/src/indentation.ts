/** Compute a line edit without executing source or normalizing its whitespace. */
export function indentCode(value: string, start: number, end: number, outdent: boolean) {
  if (!outdent && start === end) {
    return { from: start, to: end, replacement: "  ", start: start + 2, end: start + 2 };
  }
  const first = start === 0 ? 0 : value.lastIndexOf("\n", start - 1) + 1;
  const endOfSelection = end > start && value[end - 1] === "\n" ? end - 1 : end;
  const nextLine = value.indexOf("\n", endOfSelection);
  const last = nextLine < 0 ? value.length : nextLine;
  const edits: { at: number; removed: number; added: string }[] = [];
  let at = first;
  const replacement = value
    .slice(first, last)
    .split("\n")
    .map((line) => {
      const removed = outdent ? (/^(?:\t| {1,2})/.exec(line)?.[0].length ?? 0) : 0;
      const added = outdent ? "" : "  ";
      edits.push({ at, removed, added });
      at += line.length + 1;
      return added + line.slice(removed);
    })
    .join("\n");
  const transform = (position: number) => {
    let delta = 0;
    for (const edit of edits) {
      if (position < edit.at) break;
      if (position <= edit.at + edit.removed) return edit.at + delta + edit.added.length;
      delta += edit.added.length - edit.removed;
    }
    return position + delta;
  };
  return {
    from: first,
    to: last,
    replacement,
    start:
      start === end ? transform(start) : start === first && !outdent ? first : transform(start),
    end: transform(end),
  };
}
