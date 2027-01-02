/** Hit-test the existing highlight text, without moving the textarea caret or
 * guessing glyph widths. The overlay uses identical scroll, padding and font. */
export function codeOffsetAtPoint(
  field: HTMLTextAreaElement,
  layer: HTMLPreElement,
  point: { x: number; y: number },
): number | undefined {
  const rect = field.getBoundingClientRect();
  const computed = getComputedStyle(field);
  const paddingTop = parseFloat(computed.paddingTop) || 0;
  const lineHeight = parseFloat(computed.lineHeight);
  if (
    !lineHeight ||
    point.x < rect.left ||
    point.x > rect.left + field.clientWidth ||
    point.y < rect.top ||
    point.y > rect.top + field.clientHeight
  )
    return;
  const row = Math.floor((point.y - rect.top - paddingTop + field.scrollTop) / lineHeight);
  if (row < 0) return;
  const lines = field.value.split("\n");
  if (row >= lines.length || !lines[row].length) return;
  let start = 0;
  for (let line = 0; line < row; line++) start += lines[line].length + 1;
  const end = start + lines[row].length;
  const nodes: { node: Text; from: number; to: number }[] = [];
  const walker = document.createTreeWalker(layer, NodeFilter.SHOW_TEXT);
  let offset = 0;
  while (walker.nextNode()) {
    const node = walker.currentNode as Text;
    nodes.push({ node, from: offset, to: offset + node.length });
    offset += node.length;
  }
  const range = document.createRange();
  function glyph(at: number) {
    let lo = 0,
      hi = nodes.length - 1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1,
        part = nodes[mid];
      if (at < part.from) hi = mid - 1;
      else if (at >= part.to) lo = mid + 1;
      else {
        range.setStart(part.node, at - part.from);
        range.setEnd(part.node, at - part.from + 1);
        return range.getBoundingClientRect();
      }
    }
  }
  let low = start,
    high = end - 1;
  while (low <= high) {
    const middle = (low + high) >> 1,
      box = glyph(middle);
    if (!box) return;
    if (point.x < box.left) high = middle - 1;
    else if (point.x > box.right) low = middle + 1;
    else if (point.y >= box.top - 2 && point.y <= box.bottom + 2) return middle;
    else return;
  }
}
/** Real rendered caret anchor after the last typed character; same text layer. */
export function codeCaretRect(layer: HTMLPreElement, position: number) {
  const walker = document.createTreeWalker(layer, NodeFilter.SHOW_TEXT);
  const at = Math.max(0, position - 1);
  let offset = 0;
  while (walker.nextNode()) {
    const node = walker.currentNode as Text;
    if (at < offset + node.length) {
      const range = document.createRange();
      range.setStart(node, at - offset);
      range.setEnd(node, at - offset + 1);
      return range.getBoundingClientRect();
    }
    offset += node.length;
  }
}
