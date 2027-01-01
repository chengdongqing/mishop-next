/** A retained SVG content command has no dependency on React or application
 * scene schemas. Time updates are optional and never replace the SVG tree. */
export interface PreparedSvgContent {
  node: SVGElement | null;
  updateTime?: (time: number) => void;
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
    prepare: (signal: AbortSignal) => Promise<PreparedSvgContent>,
  ): Promise<void> {
    if (this.disposed) return Promise.reject(Error("Retained SVG layer disposed"));
    if (this.current && same(this.current.input, input)) return this.current.ready;
    this.current?.controller.abort();
    const controller = new AbortController();
    const snapshot: Snapshot<T> = { input, controller, ready: Promise.resolve() };
    this.current = snapshot;
    snapshot.ready = (async () => {
      try {
        const content = await prepare(controller.signal);
        if (controller.signal.aborted || this.disposed || this.current !== snapshot) return;
        this.painted = content;
        if (content.node) this.host.replaceChildren(content.node);
        else this.host.replaceChildren();
        this.filtered = Boolean(content.node?.querySelector("filter"));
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
