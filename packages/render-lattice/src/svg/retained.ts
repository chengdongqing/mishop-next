/** A retained SVG content command has no dependency on React or application
 * scene schemas. Time updates are optional and never replace the SVG tree. */
export interface PreparedSvgContent {
  node: SVGElement | null;
  /** Definitions owned by this one layer, independent of the current glyphs. */
  material?: {
    key: string;
    defs: SVGDefsElement;
    paint: ReturnType<typeof import("./material.js").materialPaint>;
  };
  updateTime?: (time: number) => void;
  /** A live text tree with no owned definitions or animated nodes can be
   * updated without recreating its SVG instance tree. */
  retainText?: boolean;
}
/** Check the entire shape before touching the visible SVG. Changing line/run
 * counts or reference IDs falls back to the existing atomic replacement. */
function sameTextTree(a: Node, b: Node): boolean {
  if (a.nodeType !== b.nodeType) return false;
  if (a.nodeType === 3) return true;
  if (!(a instanceof Element) || !(b instanceof Element)) return false;
  if (
    a.namespaceURI !== b.namespaceURI ||
    a.localName !== b.localName ||
    a.getAttribute("id") !== b.getAttribute("id") ||
    a.childNodes.length !== b.childNodes.length
  )
    return false;
  return Array.from(a.childNodes).every((child, index) =>
    sameTextTree(child, b.childNodes[index]),
  );
}
function updateTextTree(a: Node, b: Node) {
  if (a.nodeType === 3 && b.nodeType === 3) {
    if (a.nodeValue !== b.nodeValue) a.nodeValue = b.nodeValue;
    return;
  }
  if (!(a instanceof Element) || !(b instanceof Element)) return;
  for (const attr of Array.from(a.attributes))
    if (!b.hasAttributeNS(attr.namespaceURI, attr.localName))
      a.removeAttributeNS(attr.namespaceURI, attr.localName);
  for (const attr of Array.from(b.attributes))
    if (a.getAttributeNS(attr.namespaceURI, attr.localName) !== attr.value)
      a.setAttributeNS(attr.namespaceURI, attr.name, attr.value);
  Array.from(a.childNodes).forEach((child, index) => updateTextTree(child, b.childNodes[index]));
}
type Snapshot<T> = {
  input: T;
  controller: AbortController;
  ready: Promise<void>;
};

/**
 * Own one persistent SVG layer host. Position changes only mutate its local
 * transform; authored content changes alone cancel/reprepare its subtree.
 * A pending preparation survives position updates and obsolete results cannot
 * overwrite newer content. The owning renderer manages font/image resources.
 */
export class RetainedSvgLayer<T> {
  private current?: Snapshot<T>;
  private painted?: PreparedSvgContent;
  private time = 0;
  private position: string | null | undefined;
  private disposed = false;
  private composited = false;
  private requestedComposite = false;
  private currentPosition: { x: number; y: number } | null = null;
  private filtered = false;
  constructor(readonly host: SVGGElement) {}
  setPosition(position: { x: number; y: number } | null, composite = false) {
    this.currentPosition = position;
    this.requestedComposite = composite;
    // A static filtered layer must also be isolated while another layer
    // moves underneath it. Otherwise the browser can repaint that expensive
    // native SVG filter on every translation of a large background image.
    composite = composite || this.filtered;
    const next = position ? `translate(${position.x} ${position.y})` : null;
    if (this.position === next && this.composited === composite) return;
    this.composited = composite;
    this.position = next;
    if (next === null) this.host.removeAttribute("transform");
    else this.host.setAttribute("transform", next);
    // Give the browser a stable vector compositor surface for interactive
    // translations. The native SVG tree and its authored filter remain intact.
    if (position && composite) {
      this.host.style.transform = `translate(${position.x}px, ${position.y}px)`;
      this.host.style.transformOrigin = "0 0";
      this.host.style.willChange = "transform";
    } else {
      this.host.style.removeProperty("transform");
      this.host.style.removeProperty("transform-origin");
      this.host.style.removeProperty("will-change");
    }
  }
  setTime(time: number) {
    if (this.time === time) return;
    this.time = time;
    this.painted?.updateTime?.(time);
  }
  matches(input: T, same: (previous: T, current: T) => boolean) {
    return !!this.current && same(this.current.input, input);
  }
  update(
    input: T,
    same: (previous: T, current: T) => boolean,
    prepare: (signal: AbortSignal, previous?: PreparedSvgContent) => Promise<PreparedSvgContent>,
  ): Promise<void> {
    if (this.disposed) return Promise.reject(Error("Retained SVG layer disposed"));
    if (this.current && same(this.current.input, input)) return this.current.ready;
    this.current?.controller.abort();
    const controller = new AbortController();
    const snapshot: Snapshot<T> = { input, controller, ready: Promise.resolve() };
    this.current = snapshot;
    snapshot.ready = (async () => {
      try {
        const previous = this.painted;
        const content = await prepare(controller.signal, previous);
        if (controller.signal.aborted || this.disposed || this.current !== snapshot) return;
        if (
          content.retainText &&
          previous?.retainText &&
          content.material === previous.material &&
          previous.node?.parentNode === this.host &&
          content.node &&
          sameTextTree(previous.node, content.node)
        ) {
          updateTextTree(previous.node, content.node);
          this.painted = { ...content, node: previous.node };
          content.updateTime?.(this.time);
          return;
        }
        this.painted = content;
        if (!content.node) this.host.replaceChildren();
        else if (!content.material) this.host.replaceChildren(content.node);
        else if (content.material === previous?.material && previous.node?.parentNode === this.host)
          previous.node.replaceWith(content.node);
        else this.host.replaceChildren(content.material.defs, content.node);
        this.filtered = Boolean(content.material || content.node?.querySelector("filter"));
        this.setPosition(this.currentPosition, this.requestedComposite);
        content.updateTime?.(this.time);
      } catch (error) {
        if (controller.signal.aborted || this.disposed || this.current !== snapshot) return;
        this.current = undefined;
        throw error;
      }
    })();
    return snapshot.ready;
  }
  clear() {
    this.current?.controller.abort();
    this.current = undefined;
    this.painted = undefined;
    this.filtered = false;
    this.setPosition(this.currentPosition, this.requestedComposite);
    this.host.replaceChildren();
  }
  dispose() {
    this.disposed = true;
    this.current?.controller.abort();
    this.current = undefined;
    this.painted = undefined;
  }
}
