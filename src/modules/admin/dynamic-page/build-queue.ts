type BuildCallbacks<T> = {
  start: () => void;
  success: (value: T) => void;
  failure: (error: unknown) => void;
  finish: () => void;
};
/** One pending timer and one worker. A newer revision cancels and suppresses
 * all callbacks from older revisions, even if a task ignores its signal. */
export class LatestBuildQueue {
  private timer?: ReturnType<typeof setTimeout>;
  private controller?: AbortController;
  private revision = 0;
  private kind?: "automatic" | "manual";
  get manualActive() {
    return this.kind === "manual";
  }
  cancelAutomatic() {
    if (this.kind !== "automatic") return false;
    this.cancel();
    return true;
  }
  cancel() {
    this.revision++;
    this.kind = undefined;
    if (this.timer !== undefined) clearTimeout(this.timer);
    this.timer = undefined;
    this.controller?.abort();
    this.controller = undefined;
  }
  submit<T>(build: (signal: AbortSignal) => Promise<T>, callbacks: BuildCallbacks<T>, delay = 0) {
    this.cancel();
    this.kind = delay > 0 ? "automatic" : "manual";
    const revision = this.revision;
    const execute = async () => {
      this.timer = undefined;
      if (revision !== this.revision) return;
      const controller = new AbortController();
      this.controller = controller;
      callbacks.start();
      try {
        const result = await build(controller.signal);
        if (revision === this.revision && !controller.signal.aborted) callbacks.success(result);
      } catch (error) {
        if (revision === this.revision && !controller.signal.aborted) callbacks.failure(error);
      } finally {
        if (revision === this.revision) {
          this.controller = undefined;
          this.kind = undefined;
          callbacks.finish();
        }
      }
    };
    if (delay > 0) this.timer = setTimeout(() => void execute(), delay);
    else void execute();
  }
}

export function shouldAutoBuild(state: {
  enabled: boolean;
  fullscreen: boolean;
  ready: boolean;
  saving: boolean;
  currentBuild: boolean;
  hasSource: boolean;
  manualActive: boolean;
}) {
  return (
    state.enabled &&
    !state.fullscreen &&
    state.ready &&
    !state.saving &&
    !state.currentBuild &&
    state.hasSource &&
    !state.manualActive
  );
}
