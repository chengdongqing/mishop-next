// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import type { TeeinblueImportJob } from "@pod/contracts/api/imports";

const api = vi.hoisted(() => ({
  list: vi.fn<(signal?: AbortSignal) => Promise<TeeinblueImportJob[]>>(),
  enqueue: vi.fn(),
  clear: vi.fn(),
}));
vi.mock("@pod/services/teeinblueImport", () => ({
  listTeeinblueJobs: api.list,
  enqueueTeeinblueImport: api.enqueue,
  clearTeeinblueJobHistory: api.clear,
}));
vi.mock("@pod/routing/navigation", () => ({ Link: () => null }));
vi.mock("@/i18n/admin/client", () => ({ useAdminT: () => (key: string) => key }));
import { createJobStore } from "./teeinblue-jobs";

const sourceUrl = "https://example.invalid/product";
const storageKey = "pod-teeinblue-import-pending-v1";
const sample = (status: TeeinblueImportJob["status"], id = 7): TeeinblueImportJob => ({
  id,
  sourceUrl,
  downloadAssets: true,
  status,
  phase: status === "running" ? "assets" : status,
  progress: status === "completed" ? 100 : 12,
  createdAt: "",
  updatedAt: "",
});
let visible = "visible";
let cleanup: (() => void) | undefined;
let visibility: ReturnType<typeof vi.spyOn>;

function start() {
  const notify = vi.fn();
  const { store, start } = createJobStore(notify, () => ((key: string) => key) as never);
  cleanup = start();
  return { store, notify };
}
function visibilityChange(value: string) {
  visible = value;
  document.dispatchEvent(new Event("visibilitychange"));
}

beforeEach(() => {
  vi.useFakeTimers();
  api.list.mockReset().mockResolvedValue([]);
  api.enqueue.mockReset();
  api.clear.mockReset();
  localStorage.clear();
  visible = "visible";
  visibility = vi
    .spyOn(document, "visibilityState", "get")
    .mockImplementation(() => visible as DocumentVisibilityState);
});
afterEach(() => {
  cleanup?.();
  cleanup = undefined;
  visibility.mockRestore();
  vi.useRealTimers();
});

describe("Teeinblue import job polling", () => {
  it("fetches once on mount, then only on open/manual/visible while idle", async () => {
    const { store } = start();
    await vi.advanceTimersByTimeAsync(120_000);
    expect(api.list).toHaveBeenCalledTimes(1);
    store.getState().showJobs();
    await vi.advanceTimersByTimeAsync(120_000);
    expect(api.list).toHaveBeenCalledTimes(2);
    store.getState().refresh();
    await vi.advanceTimersByTimeAsync(120_000);
    expect(api.list).toHaveBeenCalledTimes(3);
    store.getState().hideJobs();
    visibilityChange("hidden");
    await vi.advanceTimersByTimeAsync(120_000);
    expect(api.list).toHaveBeenCalledTimes(3);
    visibilityChange("visible");
    await vi.advanceTimersByTimeAsync(120_000);
    expect(api.list).toHaveBeenCalledTimes(4);
  });

  it("polls every 2.5 seconds for active jobs, stops on completion, notifies once", async () => {
    const { store, notify } = start();
    await vi.advanceTimersByTimeAsync(0);
    api.enqueue.mockResolvedValue({ data: sample("queued") });
    api.list
      .mockResolvedValueOnce([sample("running")])
      .mockResolvedValueOnce([sample("completed")]);
    await store.getState().enqueue({ sourceUrl });
    await vi.advanceTimersByTimeAsync(0);
    expect(store.getState().jobs[0].status).toBe("running");
    await vi.advanceTimersByTimeAsync(2499);
    expect(api.list).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(1);
    expect(store.getState().jobs[0].status).toBe("completed");
    expect(store.getState().completedVersion).toBe(1);
    expect(notify).toHaveBeenCalledWith(sample("completed"));
    await vi.advanceTimersByTimeAsync(120_000);
    expect(api.list).toHaveBeenCalledTimes(3);
    api.list.mockResolvedValue([sample("completed")]);
    store.getState().showJobs();
    await vi.advanceTimersByTimeAsync(120_000);
    expect(api.list).toHaveBeenCalledTimes(4);
    expect(notify).toHaveBeenCalledTimes(1);
  });

  it("pauses while hidden, resumes and reports the completed import on visibility", async () => {
    api.list.mockResolvedValue([sample("running")]);
    const { store, notify } = start();
    await vi.advanceTimersByTimeAsync(0);
    visibilityChange("hidden");
    api.list.mockResolvedValue([sample("completed")]);
    await vi.advanceTimersByTimeAsync(120_000);
    expect(api.list).toHaveBeenCalledTimes(1);
    expect(notify).not.toHaveBeenCalled();
    visibilityChange("visible");
    await vi.advanceTimersByTimeAsync(120_000);
    expect(api.list).toHaveBeenCalledTimes(2);
    expect(notify).toHaveBeenCalledTimes(1);
    expect(store.getState().completedVersion).toBe(1);
  });

  it("wakes on newly pending work in another tab, and stops after unmount", async () => {
    const { store } = start();
    await vi.advanceTimersByTimeAsync(0);
    api.list.mockResolvedValue([sample("running")]);
    localStorage.setItem(storageKey, JSON.stringify(["7"]));
    window.dispatchEvent(new StorageEvent("storage", { key: storageKey, newValue: '["7"]' }));
    await vi.advanceTimersByTimeAsync(0);
    expect(store.getState().jobs[0].status).toBe("running");
    expect(api.list).toHaveBeenCalledTimes(2);
    cleanup?.();
    cleanup = undefined;
    await vi.advanceTimersByTimeAsync(120_000);
    expect(api.list).toHaveBeenCalledTimes(2);
  });

  it("checks again when a cross-tab enqueue races an older status request", async () => {
    let finish!: (jobs: TeeinblueImportJob[]) => void;
    api.list.mockReturnValueOnce(
      new Promise((resolve) => {
        finish = resolve;
      }),
    );
    const { store } = start();
    api.list.mockResolvedValue([sample("running")]);
    localStorage.setItem(storageKey, '["7"]');
    window.dispatchEvent(new StorageEvent("storage", { key: storageKey, newValue: '["7"]' }));
    finish([]);
    await vi.advanceTimersByTimeAsync(0);
    expect(api.list).toHaveBeenCalledTimes(2);
    expect(store.getState().jobs[0].status).toBe("running");
  });

  it("retries temporary failures only while tracking a pending import or an open drawer", async () => {
    api.list.mockRejectedValue(new Error("temporary"));
    const { store } = start();
    await vi.advanceTimersByTimeAsync(120_000);
    expect(api.list).toHaveBeenCalledTimes(1);
    store.getState().showJobs();
    await vi.advanceTimersByTimeAsync(12000);
    expect(api.list).toHaveBeenCalledTimes(3);
    store.getState().hideJobs();
    await vi.advanceTimersByTimeAsync(120_000);
    expect(api.list).toHaveBeenCalledTimes(3);
    api.enqueue.mockResolvedValue({ data: sample("queued") });
    await store.getState().enqueue({ sourceUrl });
    await vi.advanceTimersByTimeAsync(0);
    expect(api.list).toHaveBeenCalledTimes(4);
    api.list.mockResolvedValue([sample("completed")]);
    await vi.advanceTimersByTimeAsync(12000);
    expect(api.list).toHaveBeenCalledTimes(5);
    await vi.advanceTimersByTimeAsync(120_000);
    expect(api.list).toHaveBeenCalledTimes(5);
  });
});
