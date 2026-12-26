/** A single lazy-visibility observer for all configured preview thumbnails. */
const callbacks = new Map<Element, (visible: boolean) => void>();
let observer: IntersectionObserver | undefined;
export function observeGalleryVisibility(node: Element, notify: (visible: boolean) => void) {
  if (typeof IntersectionObserver === "undefined") {
    notify(true);
    return () => {};
  }
  callbacks.set(node, notify);
  observer ??= new IntersectionObserver((entries) => {
    for (const entry of entries) callbacks.get(entry.target)?.(entry.isIntersecting);
  });
  observer.observe(node);
  return () => {
    callbacks.delete(node);
    observer?.unobserve(node);
    if (callbacks.size) return;
    observer?.disconnect();
    observer = undefined;
  };
}
