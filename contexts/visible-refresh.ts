/** Subscribe only while mounted; never poll a background tab. A focus and
 * visibilitychange burst is one refresh, and overlapping work cannot pile up. */
export function subscribeVisibleRefresh(
  load: () => Promise<unknown>,
  intervalMs?: number,
  cooldownMs = 250,
) {
  let disposed = false;
  let inFlight = false;
  let lastStart = -Infinity;
  function refresh() {
    if (
      disposed ||
      document.visibilityState !== "visible" ||
      inFlight ||
      Date.now() - lastStart < cooldownMs
    )
      return;
    inFlight = true;
    lastStart = Date.now();
    void Promise.resolve()
      .then(() => !disposed && load())
      .catch(() => undefined)
      .finally(() => {
        inFlight = false;
      });
  }

  refresh();
  const timer = intervalMs === undefined ? undefined : window.setInterval(refresh, intervalMs);
  window.addEventListener("focus", refresh);
  document.addEventListener("visibilitychange", refresh);
  return () => {
    disposed = true;
    if (timer !== undefined) window.clearInterval(timer);
    window.removeEventListener("focus", refresh);
    document.removeEventListener("visibilitychange", refresh);
  };
}
