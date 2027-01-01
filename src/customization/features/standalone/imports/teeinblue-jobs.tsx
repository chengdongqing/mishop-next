"use client";
import { useAdminT } from "@/i18n/admin/client";
import type { AdminKey } from "@/i18n/admin/messages";

import {
  clearTeeinblueJobHistory,
  enqueueTeeinblueImport,
  listTeeinblueJobs,
} from "@pod/services/teeinblueImport";
import type { TeeinblueImportJob, TeeinblueJobInput } from "@pod/contracts/api/imports";
import { Link } from "@pod/routing/navigation";
import {
  Badge,
  Button,
  Drawer,
  Empty,
  Alert,
  Progress,
  Popconfirm,
  Space,
  Tag,
  Typography,
  Tooltip,
  App,
} from "antd";
import { CloudArrowDownIcon, TrashIcon } from "@heroicons/react/24/outline";
import { createContext, useContext, useEffect, useState, useRef, type ReactNode } from "react";
import { useStore } from "zustand";
import { createStore, type StoreApi } from "zustand/vanilla";

type JobState = {
  jobs: TeeinblueImportJob[];
  open: boolean;
  loading: boolean;
  error: AdminKey | "";
  completedVersion: number;
  showJobs(): void;
  hideJobs(): void;
  refresh(): void;
  clearHistory(id?: number): Promise<number>;
  enqueue(input: TeeinblueJobInput, signal?: AbortSignal): Promise<TeeinblueImportJob>;
};
const Context = createContext<StoreApi<JobState> | null>(null);
const key = (job: TeeinblueImportJob) => String(job.id);
const active = (job: TeeinblueImportJob) => job.status === "queued" || job.status === "running";
const labels: Record<string, AdminKey> = {
  queued: "nativeLibrary.queued",
  fetching: "nativeLibrary.fetching",
  mapping: "nativeLibrary.mapping",
  assets: "nativeLibrary.assets",
  saving: "nativeLibrary.saving",
  completed: "nativeLibrary.completed",
  failed: "nativeLibrary.failed",
};
const pendingKey = "pod-teeinblue-import-pending-v1";
function remembered(): Set<string> {
  try {
    const values: unknown = JSON.parse(localStorage.getItem(pendingKey) || "[]");
    return new Set(
      Array.isArray(values)
        ? values.filter((id): id is string => typeof id === "string").slice(-200)
        : [],
    );
  } catch {
    return new Set();
  }
}
function savePending(ids: Set<string>) {
  try {
    localStorage.setItem(pendingKey, JSON.stringify([...ids].slice(-200)));
  } catch {}
}
function displaySource(t: ReturnType<typeof useAdminT>, value: string) {
  try {
    const url = new URL(value);
    return url.origin + url.pathname;
  } catch {
    return t("nativeLibrary.productLink");
  }
}
function mergeJob(jobs: TeeinblueImportJob[], job: TeeinblueImportJob) {
  const index = jobs.findIndex((item) => key(item) === key(job));
  if (index < 0) return [job, ...jobs];
  return jobs.map((item, i) => (i === index ? job : item));
}
function draftLinks(
  t: ReturnType<typeof useAdminT>,
  job: TeeinblueImportJob,
  onNavigate?: () => void,
  compact = false,
) {
  const result = job.result;
  if (!result) return null;
  return (
    <Space wrap>
      {(compact ? result.artworkIds.slice(0, 1) : result.artworkIds).map((id, index) => (
        <Link key={id} to={"/artworks/" + id} onClick={onNavigate}>
          {result.artworkIds.length === 1
            ? t("nativeLibrary.editDesign")
            : t("nativeLibrary.editDesignIndex", { n: index + 1 })}
        </Link>
      ))}
    </Space>
  );
}

export function createJobStore(
  notify: (job: TeeinblueImportJob) => void,
  getT: () => ReturnType<typeof useAdminT>,
) {
  let mounted = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let inFlight: AbortController | undefined;
  let knownPending = new Set<string>();
  let pollGeneration = 0;
  let unauthorized = false;
  let discoverAfterFlight = false;

  const isVisible = () => document.visibilityState !== "hidden";

  function cancelScheduled() {
    if (timer !== undefined) clearTimeout(timer);
    timer = undefined;
  }
  function schedule(delay: number) {
    cancelScheduled();
    if (!mounted || unauthorized || !isVisible()) return;
    timer = setTimeout(() => {
      timer = undefined;
      void refresh();
    }, delay);
  }
  function scheduleNext() {
    const { jobs, open, error } = store.getState();
    // Step through an active import; retry an unavailable status while the
    // user is watching or a pending import is remembered. An idle history
    // does not need polling from every page of the customization admin.
    if (error && (open || knownPending.size || jobs.some(active))) schedule(12000);
    else if (jobs.some(active)) schedule(2500);
    else cancelScheduled();
  }
  function record(jobs: TeeinblueImportJob[]) {
    let completed = 0;
    for (const job of jobs) {
      const id = key(job);
      if (active(job)) {
        knownPending.add(id);
      } else if (knownPending.has(id) && document.visibilityState !== "hidden") {
        knownPending.delete(id);
        if (job.status === "completed") completed++;
        notify(job);
      }
    }
    savePending(knownPending);
    store.setState((state) => ({
      jobs,
      completedVersion: state.completedVersion + completed,
      error: "",
    }));
  }
  async function refresh() {
    if (!mounted || unauthorized || !isVisible()) return;
    if (inFlight) return;
    cancelScheduled();
    discoverAfterFlight = false;
    const generation = ++pollGeneration;
    const controller = new AbortController();
    inFlight = controller;
    store.setState({ loading: true });
    try {
      const jobs = await listTeeinblueJobs(controller.signal);
      if (mounted && generation === pollGeneration && !controller.signal.aborted) record(jobs);
    } catch (error) {
      if (mounted && !controller.signal.aborted && generation === pollGeneration) {
        unauthorized = error instanceof Error && error.name === "Unauthorized";
        store.setState({
          error: unauthorized
            ? "nativeLibrary.sessionExpired"
            : "nativeLibrary.jobStatusUnavailable",
        });
      }
    } finally {
      if (inFlight === controller) inFlight = undefined;
      if (mounted && generation === pollGeneration) {
        store.setState({ loading: false });
        if (discoverAfterFlight) schedule(0);
        else scheduleNext();
      }
    }
  }

  const store = createStore<JobState>((set, get) => ({
    jobs: [],
    open: false,
    loading: false,
    error: "",
    completedVersion: 0,
    showJobs() {
      set({ open: true });
      void refresh();
    },
    hideJobs() {
      set({ open: false });
      if (!get().jobs.some(active) && !knownPending.size) cancelScheduled();
    },
    refresh() {
      if (unauthorized) return;
      void refresh();
    },
    async clearHistory(id) {
      const removed = new Set((await clearTeeinblueJobHistory(id)).map(String));
      if (!mounted) return removed.size;
      // A stale poll must not restore records that the server just archived.
      pollGeneration++;
      inFlight?.abort();
      inFlight = undefined;
      removed.forEach((key) => knownPending.delete(key));
      savePending(knownPending);
      set({
        jobs: get().jobs.filter((job) => !removed.has(key(job))),
        loading: false,
      });
      schedule(0);
      return removed.size;
    },
    async enqueue(input, signal) {
      const response = await enqueueTeeinblueImport(input, signal);
      const job = response.data;
      if (!job) throw new Error(getT()("nativeLibrary.missingJob"));
      if (!mounted) return job;
      // Ignore an older poll that was started before this enqueue completed.
      pollGeneration++;
      inFlight?.abort();
      inFlight = undefined;
      knownPending.add(key(job));
      record(mergeJob(get().jobs, job));
      set({ loading: false });
      schedule(0);
      return job;
    },
  }));
  return {
    store,
    start() {
      mounted = true;
      unauthorized = false;
      knownPending = remembered();
      void refresh();
      const visible = () => {
        if (isVisible()) void refresh();
        else cancelScheduled();
      };
      // A new import submitted in another tab writes the pending IDs. Wake
      // this idle tab without keeping a perpetual discovery polling loop.
      const pendingChanged = (event: StorageEvent) => {
        if (event.key !== pendingKey || !isVisible()) return;
        if (![...remembered()].some((id) => !knownPending.has(id))) return;
        // The current read may have started before the other tab enqueued.
        if (inFlight) discoverAfterFlight = true;
        else void refresh();
      };
      document.addEventListener("visibilitychange", visible);
      window.addEventListener("storage", pendingChanged);
      return () => {
        mounted = false;
        discoverAfterFlight = false;
        pollGeneration++;
        inFlight?.abort();
        inFlight = undefined;
        cancelScheduled();
        document.removeEventListener("visibilitychange", visible);
        window.removeEventListener("storage", pendingChanged);
      };
    },
  };
}

export function TeeinblueJobsProvider({
  children,
  enabled = true,
}: {
  children: ReactNode;
  enabled?: boolean;
}) {
  const translator = useAdminT();
  const latestTranslator = useRef(translator);
  useEffect(() => {
    latestTranslator.current = translator;
  }, [translator]);
  const { notification } = App.useApp();
  const [controller] = useState<ReturnType<typeof createJobStore>>(() =>
    createJobStore(
      (job) => {
        const t = latestTranslator.current;
        if (job.status === "completed") {
          notification.success({
            key: "teeinblue-job-" + key(job),
            title: t("nativeLibrary.importComplete"),
            description: (
              <Space orientation="vertical">
                <span>
                  {job.result?.reused
                    ? t("nativeLibrary.reusedNotDuplicated")
                    : t("nativeLibrary.designReady")}
                </span>
                {draftLinks(t, job, () => controller.store.getState().hideJobs(), true)}
                <Button
                  type="link"
                  size="small"
                  onClick={() => controller.store.getState().showJobs()}
                >
                  {t("nativeLibrary.viewJobs")}
                </Button>
              </Space>
            ),
            duration: 8,
          });
        } else {
          notification.error({
            key: "teeinblue-job-" + key(job),
            title: t("nativeLibrary.importFailed"),
            description: (
              <Space orientation="vertical">
                <span>{job.error || t("nativeLibrary.checkJob")}</span>
                <Button
                  type="link"
                  size="small"
                  onClick={() => controller.store.getState().showJobs()}
                >
                  {t("nativeLibrary.viewJobs")}
                </Button>
              </Space>
            ),
            duration: 8,
          });
        }
      },
      () => latestTranslator.current,
    ),
  );
  useEffect(() => (enabled ? controller.start() : undefined), [controller, enabled]);
  return (
    <Context.Provider value={controller.store}>
      {children}
      {enabled && <ImportJobsDrawer />}
    </Context.Provider>
  );
}
export function useTeeinblueJobs<T>(selector: (state: JobState) => T) {
  const store = useContext(Context);
  if (!store) throw new Error("导入任务需要后台上下文");
  return useStore(store, selector);
}
export function ImportJobsButton() {
  const t = useAdminT();
  const count = useTeeinblueJobs((state) => state.jobs.filter(active).length);
  const show = useTeeinblueJobs((state) => state.showJobs);
  const label = count ? t("nativeLibrary.jobCount", { n: count }) : t("nativeLibrary.jobs");
  return (
    <Tooltip title={label} placement="bottom">
      <Badge count={count} size="small" offset={[-1, 2]}>
        <Button
          htmlType="button"
          icon={<CloudArrowDownIcon className="size-4 shrink-0" aria-hidden="true" />}
          onClick={show}
          aria-label={label}
        />
      </Badge>
    </Tooltip>
  );
}

function ImportJobsDrawer() {
  const t = useAdminT();
  const open = useTeeinblueJobs((state) => state.open);
  const jobs = useTeeinblueJobs((state) => state.jobs);
  const loading = useTeeinblueJobs((state) => state.loading);
  const error = useTeeinblueJobs((state) => state.error);
  const hide = useTeeinblueJobs((state) => state.hideJobs);
  const refresh = useTeeinblueJobs((state) => state.refresh);
  const enqueue = useTeeinblueJobs((state) => state.enqueue);
  const clearHistory = useTeeinblueJobs((state) => state.clearHistory);
  const [retrying, setRetrying] = useState<string | null>(null);
  const [clearing, setClearing] = useState<string | null>(null);
  const terminalCount = jobs.filter((job) => !active(job)).length;
  const { notification } = App.useApp();
  async function clear(id?: number) {
    if (clearing !== null) return;
    setClearing(id === undefined ? "all" : String(id));
    try {
      const count = await clearHistory(id);
      notification.success({
        title: count
          ? t("nativeLibrary.clearedCount", { n: count })
          : t("nativeLibrary.nothingToClear"),
      });
    } catch {
      /* request helper already showed the error */
    } finally {
      setClearing(null);
    }
  }
  async function retry(job: TeeinblueImportJob) {
    if (retrying) return;
    setRetrying(key(job));
    try {
      await enqueue({
        sourceUrl: job.sourceUrl,
        downloadAssets: job.downloadAssets,
      });
      notification.success({ title: t("nativeLibrary.retryStarted") });
    } catch {
      /* request helper already showed the error */
    } finally {
      setRetrying(null);
    }
  }
  return (
    <Drawer
      open={open}
      destroyOnHidden
      title={t("nativeLibrary.jobTitle")}
      size={550}
      onClose={hide}
      extra={
        <Space>
          <Popconfirm
            title={t("nativeLibrary.clearAllHistory")}
            description={t("nativeLibrary.historyOnly")}
            okText={t("nativeLibrary.clear")}
            cancelText={t("common.cancel")}
            onConfirm={() => clear()}
          >
            <Button
              danger
              disabled={!terminalCount || clearing !== null}
              loading={clearing === "all"}
            >
              {t("nativeLibrary.clearHistory")}
            </Button>
          </Popconfirm>
          <Button onClick={refresh} loading={loading}>
            {t("nativeLibrary.refreshStatus")}
          </Button>
        </Space>
      }
    >
      <Space orientation="vertical" style={{ width: "100%" }} size="middle">
        <Alert type="info" showIcon title={t("nativeLibrary.continues")} />
        {error && <Alert type="warning" showIcon title={t(error)} />}
        {!jobs.length && !loading && <Empty description={t("nativeLibrary.historyEmpty")} />}
        {jobs.map((job) => (
          <section
            key={key(job)}
            aria-label={t("nativeLibrary.jobLabel", { n: job.id })}
            className="rounded border border-slate-300 p-4"
          >
            <Space orientation="vertical" style={{ width: "100%" }}>
              <div data-import-job-header className="flex w-full items-start justify-between gap-3">
                <Space wrap className="min-w-0 flex-1">
                  <Tag
                    color={
                      job.status === "completed"
                        ? "success"
                        : job.status === "failed"
                          ? "error"
                          : "processing"
                    }
                  >
                    {job.status === "completed"
                      ? t("nativeLibrary.completed")
                      : job.status === "failed"
                        ? t("nativeLibrary.failed")
                        : job.status === "queued"
                          ? t("nativeLibrary.queued")
                          : t("nativeLibrary.active")}
                  </Tag>
                  <Typography.Text strong>
                    {t(labels[job.phase] || labels[job.status] || "nativeLibrary.waiting")}
                  </Typography.Text>
                </Space>
                {!active(job) && (
                  <Tooltip title={t("nativeLibrary.deleteJobHistory")} placement="left">
                    <Popconfirm
                      title={t("nativeLibrary.deleteOneJob")}
                      description={t("nativeLibrary.assetsRetained")}
                      okText={t("common.delete")}
                      cancelText={t("common.cancel")}
                      disabled={clearing !== null}
                      onConfirm={() => clear(job.id)}
                    >
                      <Button
                        type="text"
                        danger
                        size="small"
                        className="shrink-0"
                        disabled={clearing !== null}
                        loading={clearing === key(job)}
                        aria-label={t("nativeLibrary.deleteJobId", { n: job.id })}
                        icon={<TrashIcon className="size-4 shrink-0" aria-hidden="true" />}
                      />
                    </Popconfirm>
                  </Tooltip>
                )}
              </div>
              <Typography.Paragraph
                ellipsis={{ rows: 2, expandable: true }}
                style={{ marginBottom: 0, overflowWrap: "anywhere" }}
              >
                {displaySource(t, job.sourceUrl)}
              </Typography.Paragraph>
              <Progress
                percent={Math.min(100, Math.max(0, job.progress || 0))}
                status={
                  job.status === "failed"
                    ? "exception"
                    : job.status === "completed"
                      ? "success"
                      : "active"
                }
              />
              {job.assetProgress && job.assetProgress.total > 0 && (
                <Typography.Text type="secondary">
                  {t("nativeLibrary.assetsProgress", {
                    processed: job.assetProgress.processed,
                    total: job.assetProgress.total,
                    succeeded: job.assetProgress.succeeded,
                  })}
                </Typography.Text>
              )}
              {job.status === "completed" && job.result && (
                <>
                  <Typography.Text>
                    {job.result.reused
                      ? t("nativeLibrary.reusedDraft")
                      : t("nativeLibrary.createdDraft")}
                    {t("nativeLibrary.counts", {
                      artworks: job.result.counts.artworks,
                      layers: job.result.counts.layers,
                    })}
                  </Typography.Text>
                  {draftLinks(t, job, hide)}
                  {!!job.result.warnings.length && (
                    <details>
                      <summary>
                        {t("nativeLibrary.warnings", { n: job.result.warnings.length })}
                      </summary>
                      <ul className="list-disc space-y-2 pl-5">
                        {job.result.warnings.map((warning, index) => (
                          <li key={warning.code + index}>
                            {warning.item ? warning.item + ": " : ""}
                            {warning.message}
                          </li>
                        ))}
                      </ul>
                    </details>
                  )}
                </>
              )}
              {job.status === "failed" && (
                <>
                  <Alert
                    type="error"
                    showIcon
                    title={job.error || t("nativeLibrary.genericImportFailed")}
                  />
                  <Button
                    onClick={() => void retry(job)}
                    loading={retrying === key(job)}
                    disabled={retrying !== null}
                  >
                    {t("nativeLibrary.retryJob")}
                  </Button>
                </>
              )}
            </Space>
          </section>
        ))}
      </Space>
    </Drawer>
  );
}
