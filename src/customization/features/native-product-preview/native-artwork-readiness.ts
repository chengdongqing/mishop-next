/** One DOM observer for all live mockups. The design engine owns each source;
 * preview consumers only reference it, never clone or rasterize it. */
type Subscription = { ids: readonly string[]; notify: (ready: boolean) => void };
const subscribers = new Set<Subscription>();
let observer: MutationObserver | undefined;
let frame: number | undefined;
let readyIds = new Set<string>();

function update({ ids, notify }: Subscription) {
  notify(ids.every((id) => readyIds.has(id)));
}

function scan() {
  const ids = new Map<string, { count: number; valid: boolean }>();
  for (const node of document.querySelectorAll<SVGSVGElement | HTMLCanvasElement>(
    'svg[id^="artwork_"],canvas[id^="artwork_"]',
  )) {
    const id = node.id;
    const previous = ids.get(id);
    const box =
      node instanceof HTMLCanvasElement
        ? node.dataset.ready
          ? node
          : null
        : [
              ...node.querySelectorAll("[data-renderlattice-layer],[data-renderlattice-auxiliary]"),
            ].every(
              (layer) =>
                layer.hasAttribute("data-renderlattice-ready") ||
                layer.hasAttribute("data-renderlattice-error"),
            )
          ? node.viewBox?.baseVal
          : null;
    ids.set(id, {
      count: (previous?.count ?? 0) + 1,
      valid: Boolean(box && box.width > 0 && box.height > 0),
    });
  }
  readyIds = new Set(
    [...ids].filter(([, info]) => info.count === 1 && info.valid).map(([id]) => id),
  );
  for (const subscriber of subscribers) update(subscriber);
}
export function observeNativeArtworkReadiness(
  ids: readonly string[],
  notify: Subscription["notify"],
) {
  const subscription = { ids, notify };
  subscribers.add(subscription);
  if (!observer) {
    observer = new MutationObserver(() => {
      if (frame !== undefined) return;
      frame = requestAnimationFrame(() => {
        frame = undefined;
        scan();
      });
    });
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: [
        "data-ready",
        "data-renderlattice-ready",
        "data-renderlattice-error",
        "id",
        "viewBox",
        "width",
        "height",
      ],
    });
    scan();
  } else update(subscription);
  return () => {
    subscribers.delete(subscription);
    if (subscribers.size) return;
    observer?.disconnect();
    observer = undefined;
    if (frame !== undefined) cancelAnimationFrame(frame);
    frame = undefined;
    readyIds.clear();
  };
}
