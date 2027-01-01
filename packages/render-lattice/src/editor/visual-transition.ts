let serial = 0;
/** Capture the previous valid presentation synchronously before a host replaces its children.
 * The snapshot is inert, short-lived, and preserves Canvas backing pixels and native SVG.
 * Its contents cannot participate in editor hit testing, layer lookup, or accessibility. */
export function captureVisualFrame(source: HTMLElement | SVGElement): HTMLElement {
  const doc = source.ownerDocument,
    snapshot = doc.createElement("div");
  snapshot.dataset.renderlatticeTransition = "";
  snapshot.setAttribute("aria-hidden", "true");
  snapshot.inert = true;
  snapshot.style.cssText =
    "position:absolute;left:0;top:0;width:100%;height:100%;overflow:visible;pointer-events:none;z-index:2147483000;";
  const active = Array.from(source.children).find((el) =>
    el.hasAttribute("data-renderlattice-transition"),
  );
  const original = active ?? source,
    ids = new Map<string, string>(),
    prefix = "renderlattice-transition-" + ++serial + "-";
  const clone = original.cloneNode(true) as Element;
  const originals = [original, ...original.querySelectorAll("*")],
    copies = [clone, ...clone.querySelectorAll("*")];
  for (let i = 0; i < copies.length; i++) {
    const dst = copies[i],
      src = originals[i];
    if (src instanceof HTMLCanvasElement && dst instanceof HTMLCanvasElement) {
      dst.width = src.width;
      dst.height = src.height;
      try {
        dst.getContext("2d")?.drawImage(src, 0, 0);
      } catch {
        /* Invalid or protected transient canvas. */
      }
    }
    if (dst.id) {
      ids.set(dst.id, prefix + dst.id);
      dst.id = prefix + dst.id;
    }
    for (const attr of Array.from(dst.attributes)) {
      if (
        attr.name === "data-ready" ||
        attr.name.startsWith("data-renderlattice-ready") ||
        attr.name === "data-renderlattice-layer" ||
        attr.name === "data-artwork-canvas" ||
        attr.name === "data-model-composition-canvas" ||
        attr.name === "data-editor-controls-canvas"
      )
        dst.removeAttribute(attr.name);
    }
  }
  for (const dst of copies)
    for (const attr of Array.from(dst.attributes)) {
      if (attr.name === "id") continue;
      let v = attr.value;
      for (const [from, to] of ids) {
        if (v === "#" + from) v = "#" + to;
        v = v.split("url(#" + from + ")").join("url(#" + to + ")");
      }
      if (v !== attr.value) dst.setAttributeNS(attr.namespaceURI, attr.name, v);
    }
  snapshot.append(...Array.from(clone.childNodes));
  return snapshot;
}
/** Keep one previous presentation visible while a backend prepares, then commit
 * the new DOM atomically. Opacity (not display/visibility) keeps target layout,
 * IntersectionObserver, decoding and canvas sizing active.
 * Rapid switches can capture the currently retained presentation again. */
export function holdVisualFrame(
  host: HTMLElement,
  snapshot: HTMLElement,
  ready: () => boolean,
  target?: HTMLElement | SVGElement | readonly (HTMLElement | SVGElement)[],
): () => void {
  const targets = target
    ? ((Array.isArray(target) ? target : [target]) as readonly (HTMLElement | SVGElement)[])
    : [...host.children].filter(
        (el): el is HTMLElement | SVGElement =>
          el instanceof HTMLElement || el instanceof SVGElement,
      );
  const styles = targets.map((el) => ({
    el,
    opacity: el.style.opacity,
    pointerEvents: el.style.pointerEvents,
  }));
  for (const { el } of styles) {
    el.style.opacity = "0";
    el.style.pointerEvents = "none";
  }
  host.append(snapshot);
  let stopped = false,
    frame = 0;
  const observer = new MutationObserver(schedule);
  const timeout = setTimeout(finish, 10000);
  function finish() {
    if (stopped) return;
    stopped = true;
    observer.disconnect();
    clearTimeout(timeout);
    cancelAnimationFrame(frame);
    for (const { el, opacity, pointerEvents } of styles) {
      el.style.opacity = opacity;
      el.style.pointerEvents = pointerEvents;
    }
    snapshot.remove();
    for (const c of snapshot.querySelectorAll("canvas")) c.width = c.height = 0;
    snapshot.replaceChildren();
  }
  function schedule() {
    if (!stopped && !frame)
      frame = requestAnimationFrame(() => {
        frame = 0;
        if (ready()) finish();
        else schedule();
      });
  }
  observer.observe(host, { subtree: true, childList: true, attributes: true });
  schedule();
  return finish;
}
