import "server-only";
import { createHash, randomUUID } from "node:crypto";
import type {
  TeeinblueCommitResult,
  TeeinblueImportJob,
  TeeinblueImportWarning,
  TeeinblueJobInput,
  TeeinblueJobPhase,
} from "../../contracts/api/imports";
import { accessState } from "../store";
import { domainCollections, DomainError, rows } from "../domain";
import type { State } from "../seed";
import { downloadTeeinblueAssets, type AssetDenial } from "./teeinblue-assets";
import { googleFonts } from "../google-fonts-instance";
import { planImportedGoogleFonts, resolveImportedGoogleFonts } from "./teeinblue-google-fonts";
import { importArtworks, repairImportedArtworks, reuseImportedAssets } from "./teeinblue-artworks";
import {
  fetchTeeinblueConfig,
  parseTeeinblueSource,
  SourceError,
  validateConfig,
  type RecordValue,
} from "./teeinblue-source";

import { archiveImportHistory } from "./teeinblue-history";

const COLLECTION = "teeinblue_import_jobs";
const LEASE_MS = 3 * 60_000;
const MAX_PENDING = 10;
type StoredJob = TeeinblueImportJob & {
  leaseToken?: string;
  leaseUntil?: number;
  attempts: number;
  historyHiddenAt?: string;
  assetDenials?: AssetDenial[];
  sourceIdentity?: string;
  sourceFingerprint?: string;
};
type Claim = {
  id: number;
  token: string;
  sourceUrl: string;
  categoryId: number;
  downloadAssets: boolean;
  repairOfJobId?: number;
};
const now = () => new Date().toISOString();
function jobs(state: State): StoredJob[] {
  return (state.records[COLLECTION] ??= []) as StoredJob[];
}
function originalImport(state: State, identity: string, currentId: number) {
  return jobs(state).find(
    (j) =>
      j.id !== currentId &&
      !j.repairOfJobId &&
      j.status === "completed" &&
      j.sourceIdentity === identity &&
      j.result &&
      !j.result.reused &&
      j.sourceFingerprint,
  );
}
function allDraftsExist(state: State, result: TeeinblueCommitResult, draftOnly = false) {
  return (
    result.artworkIds.length > 0 &&
    result.artworkIds.every((id) =>
      rows(state, "custom_template").some(
        (a) => a.id === id && (!draftOnly || (a.status === "0" && !a.publish)),
      ),
    )
  );
}
function latestRepair(state: State, original: StoredJob) {
  return jobs(state)
    .filter((j) => j.repairOfJobId === original.id && j.status === "completed" && j.result)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0];
}
function noCommerceWarning(warnings: TeeinblueImportWarning[]) {
  if (!warnings.some((w) => w.code === "host-catalog-owned"))
    warnings.unshift({
      code: "host-catalog-owned",
      item: "campaign",
      message:
        "仅导入设计与授权资源，不创建独立商品、营销活动或订单；请在 MiShop 商品中关联定制设计。",
    });
}
function publicJob(job: StoredJob): TeeinblueImportJob {
  const {
    leaseToken: _token,
    leaseUntil: _lease,
    attempts: _attempts,
    assetDenials: _denials,
    sourceIdentity: _sourceIdentity,
    sourceFingerprint: _sourceFingerprint,
    historyHiddenAt: _historyHiddenAt,
    ...visible
  } = job;
  return visible;
}
function writer(jobId: number, token: string, fn: (job: StoredJob) => void): Promise<void> {
  return accessState(
    true,
    (state) => {
      const job = jobs(state).find((j) => j.id === jobId);
      if (!job || job.status !== "running" || job.leaseToken !== token)
        throw new SourceError("导入任务已由另一工作进程接管", 409);
      fn(job);
      job.updatedAt = now();
      if (job.status === "running") job.leaseUntil = Date.now() + LEASE_MS;
    },
    [COLLECTION],
  );
}
async function claim(): Promise<Claim | undefined> {
  return accessState(
    true,
    (state) => {
      const all = jobs(state);
      const t = Date.now();
      // A process restart leaves a durable lease. Expired jobs resume from
      // public configuration, while active workers cannot double-commit.
      if (all.some((j) => j.status === "running" && (j.leaseUntil || 0) >= t)) return;
      const job = all.find(
        (j) => j.status === "queued" || (j.status === "running" && (j.leaseUntil || 0) < t),
      );
      if (!job) return;
      if (job.attempts >= 3) {
        job.status = "failed";
        job.phase = "failed";
        job.error = "导入任务多次中断，请重新提交";
        job.updatedAt = now();
        return;
      }
      const token = randomUUID();
      Object.assign(job, {
        status: "running",
        phase: "fetching",
        progress: 5,
        updatedAt: now(),
        leaseToken: token,
        leaseUntil: t + LEASE_MS,
        attempts: job.attempts + 1,
      });
      delete job.error;
      return {
        id: job.id,
        token,
        sourceUrl: job.sourceUrl,
        categoryId: job.categoryId,
        downloadAssets: job.downloadAssets,
        repairOfJobId: job.repairOfJobId,
      };
    },
    [COLLECTION],
  );
}
function fingerprint(config: RecordValue) {
  // Do not persist or return raw provider configuration (notably global
  // UI settings and any API-key-named fields); only fingerprint the source
  // resource sections needed to compare a repeated import.
  return createHash("sha256")
    .update(
      JSON.stringify({
        id: config.id,
        name: config.name,
        field_positions: config.field_positions,
        artworks: config.artworks,
        campaign_products: config.campaign_products,
        campaign_artworks: config.campaign_artworks,
        clipart_categories: config.clipart_categories,
      }),
    )
    .digest("hex");
}
const collections = [
  ...new Set([
    COLLECTION,
    "custom_category",
    "media",
    ...domainCollections("custom_template").filter(
      (collection) => collection !== "custom_activity",
    ),
  ]),
];
async function run(job: Claim) {
  const { id: jobId, token } = job;
  const update = (phase: TeeinblueJobPhase, progress: number) =>
    writer(jobId, token, (j) => {
      j.phase = phase;
      j.progress = Math.max(j.progress, progress);
    });
  try {
    const source = await fetchTeeinblueConfig(job.sourceUrl);
    const counts = validateConfig(source.config),
      hash = fingerprint(source.config);
    await writer(jobId, token, (j) => {
      j.phase = "mapping";
      j.progress = Math.max(j.progress, 15);
      j.sourceIdentity = source.sourceIdentity;
    });
    const warnings: TeeinblueImportWarning[] = [];
    const priorAssets = await accessState(
      false,
      (state) => {
        const matching = jobs(state).filter(
          (j) =>
            j.id !== jobId &&
            (j.sourceIdentity === source.sourceIdentity || j.sourceUrl === job.sourceUrl),
        );
        return {
          denials: matching.flatMap((j) => j.assetDenials || []),
          items: matching.flatMap((j) =>
            (j.result?.warnings || [])
              .filter(
                (w) =>
                  w.code === "asset-denied" ||
                  (w.code === "asset-provider-blocked" && w.message.includes("拒绝")),
              )
              .map((w) => w.item),
          ),
        };
      },
      [COLLECTION],
    );

    // Avoid asset retrieval on already imported sources. An import never
    // overwrites an edited draft, even when the source changed.
    const existing = await accessState(
      false,
      (state) => {
        const original = originalImport(state, source.sourceIdentity, jobId);
        if (!original || !original.result) return;
        if (job.repairOfJobId && original.id !== job.repairOfJobId)
          throw new DomainError("补全任务与原导入设计不匹配");
        if (!allDraftsExist(state, original.result, Boolean(job.repairOfJobId)))
          throw new DomainError("原导入设计已删除或不再是未发布草稿，未覆盖现有资源");
        const latest = latestRepair(state, original);
        const attempts = jobs(state).filter(
          (j) => j.id === original.id || j.repairOfJobId === original.id,
        );
        return {
          id: original.id,
          hash: original.sourceFingerprint,
          rights: original.downloadAssets || Boolean(latest),
          recorded: latest?.result || original.result,
          originalUpdatedAt: (latest || original).updatedAt,
          priorDenials: attempts.flatMap((j) => j.assetDenials || []),
          deniedItems: attempts.flatMap((j) =>
            (j.result?.warnings || [])
              .filter(
                (w) =>
                  w.code === "asset-denied" ||
                  (w.code === "asset-provider-blocked" && w.message.includes("拒绝")),
              )
              .map((w) => w.item),
          ),
          assets: job.repairOfJobId
            ? reuseImportedAssets(state, source.config, original.result.categoryIds, warnings)
            : new Map<string, string>(),
        };
      },
      collections,
    );
    if (job.repairOfJobId && !existing) throw new DomainError("原导入设计不存在，无法补全");
    if (existing && existing.hash !== hash)
      throw new DomainError("此来源已有导入设计，配置已变更。请先核对原设计，避免覆盖本地编辑。");
    noCommerceWarning(warnings);
    await update("assets", 20);
    // Structure-only imports and duplicate idempotent imports must not
    // initiate new provider requests. Resolve Google files only when the
    // operator explicitly opted to acquire assets for this job.
    const fontRequests =
      job.downloadAssets && (!existing || job.repairOfJobId)
        ? planImportedGoogleFonts(source.config, warnings)
        : [];
    let mediaProgress = { processed: 0, total: 0, succeeded: 0 };
    const combinedProgress = (processed: number, total: number, succeeded: number) =>
      writer(jobId, token, (j) => {
        j.phase = "assets";
        j.progress = Math.max(j.progress, 20 + Math.round((55 * processed) / Math.max(1, total)));
        if (!j.assetProgress || processed >= j.assetProgress.processed)
          j.assetProgress = { processed, total, succeeded };
      });
    const assets =
      existing && !job.repairOfJobId
        ? { assetUrls: new Map<string, string>(), media: [] }
        : await downloadTeeinblueAssets(
            { ...source.config, campaign_products: [], campaign_artworks: [] },
            job.downloadAssets,
            warnings,
            (done, total, succeeded) => {
              if (done >= mediaProgress.processed)
                mediaProgress = { processed: done, total, succeeded };
              return combinedProgress(
                mediaProgress.processed,
                mediaProgress.total + fontRequests.length,
                mediaProgress.succeeded,
              );
            },
            existing?.assets,
            new Set(
              [...priorAssets.denials, ...(existing?.priorDenials || [])].map((d) => d.fingerprint),
            ),
            new Set([...priorAssets.items, ...(existing?.deniedItems || [])]),
            (entry) =>
              writer(jobId, token, (j) => {
                const denials = (j.assetDenials ??= []);
                if (!denials.some((d) => d.fingerprint === entry.fingerprint)) denials.push(entry);
              }),
          );
    // Cache validated Google font bytes before the native write transaction.
    // Downloaded files are immutable/reusable if a job is interrupted.
    const resolvedGoogleFonts = await resolveImportedGoogleFonts(
      fontRequests,
      googleFonts,
      warnings,
      (done, total, succeeded) =>
        combinedProgress(
          mediaProgress.processed + done,
          mediaProgress.total + total,
          mediaProgress.succeeded + succeeded,
        ),
    );
    await update("saving", 80);
    await accessState(
      true,
      (state) => {
        const stored = jobs(state).find((j) => j.id === jobId);
        if (!stored || stored.status !== "running" || stored.leaseToken !== token)
          throw new SourceError("导入任务已被接管", 409);
        if (!rows(state, "custom_category").some((c) => c.id === job.categoryId))
          throw new DomainError("目标设计分类不存在");
        const prior = originalImport(state, source.sourceIdentity, jobId);
        let result: TeeinblueCommitResult;
        if (prior?.result) {
          if (
            prior.sourceFingerprint !== hash ||
            !allDraftsExist(state, prior.result, Boolean(job.repairOfJobId))
          )
            throw new DomainError("已有导入设计变化，未覆盖本地编辑");
          const latest = latestRepair(state, prior);
          const recorded = latest?.result || prior.result;
          if (job.repairOfJobId) {
            if (prior.id !== job.repairOfJobId || !existing?.originalUpdatedAt)
              throw new DomainError("仅可补全未发布的原始导入设计");
            for (const m of assets.media)
              if (!rows(state, "media").some((x) => x.key === m.key))
                rows(state, "media").push({ id: state.nextId++, ...m });
            const artworkRepair = repairImportedArtworks(
              state,
              source.config,
              recorded,
              existing.originalUpdatedAt,
              warnings,
              assets.assetUrls,
              resolvedGoogleFonts,
            );
            result = {
              ...recorded,
              campaignId: 0,
              productIds: [],
              reused: true,
              repair: { ...artworkRepair, mockupsFixed: 0, productsFixed: 0 },
              warnings: warnings.slice(0, 1000),
            };
          } else {
            result = {
              ...recorded,
              campaignId: 0,
              productIds: [],
              reused: true,
              warnings: [...recorded.warnings],
            };
            noCommerceWarning(result.warnings);
            if ((prior.downloadAssets || Boolean(latest)) !== job.downloadAssets)
              result.warnings.push({
                code: "asset-mode",
                item: "artwork",
                message: "已有导入设计，未覆盖图片或本地编辑；如需补全资源请使用原任务的补全功能",
              });
          }
        } else {
          if (job.repairOfJobId) throw new DomainError("原导入设计不存在");
          for (const m of assets.media)
            if (!rows(state, "media").some((x) => x.key === m.key))
              rows(state, "media").push({ id: state.nextId++, ...m });
          const imported = importArtworks(
            state,
            source.config,
            job.categoryId,
            warnings,
            assets.assetUrls,
            resolvedGoogleFonts,
          );
          result = {
            campaignId: 0,
            artworkIds: [...imported.artworkIds.values()],
            productIds: [],
            categoryIds: imported.categoryIds,
            reused: false,
            counts,
            warnings: warnings.slice(0, 1000),
          };
        }
        // Persist provenance in the import job, not a legacy commerce record.
        stored.sourceFingerprint = hash;
        stored.status = "completed";
        stored.phase = "completed";
        stored.progress = 100;
        stored.updatedAt = now();
        stored.result = result;
        delete stored.leaseToken;
        delete stored.leaseUntil;
        delete stored.error;
      },
      collections,
    );
  } catch (error) {
    const safe =
      error instanceof SourceError || error instanceof DomainError
        ? error.message
        : "导入失败，请稍后重试或检查来源格式";
    // Failure never modifies an existing document. Downloaded content uses
    // deterministic hashes; an interrupted job can safely reuse those bytes.
    try {
      await writer(jobId, token, (j) => {
        j.status = "failed";
        j.phase = "failed";
        j.error = safe.slice(0, 300);
        delete j.leaseToken;
        delete j.leaseUntil;
      });
    } catch {}
  }
}

// A process-local runner claims only one job at a time. The job state and
// transaction lease are durable in SQLite/Postgres, so restart/poll can
// resume. Self-hosted Node should keep the process alive; a serverless
// deployment needs a durable external scheduler to call the worker.
const globalRunner = globalThis as typeof globalThis & {
  __podTeeinblueRunner?: { running: boolean };
};
const runner = (globalRunner.__podTeeinblueRunner ??= { running: false });
export function kickTeeinblueJobs() {
  if (runner.running) return;
  runner.running = true;
  void (async () => {
    try {
      for (;;) {
        const next = await claim();
        if (!next) break;
        await run(next);
      }
    } finally {
      runner.running = false;
    }
  })().catch(() => {});
}

export async function startTeeinblueJob(input: TeeinblueJobInput): Promise<TeeinblueImportJob> {
  const parsed = parseTeeinblueSource(input.sourceUrl);
  const downloadAssets = input.downloadAssets !== false;
  const value = await accessState(
    true,
    (state) => {
      if (!rows(state, "custom_category").some((c) => c.id === input.categoryId))
        throw new DomainError("目标设计分类不存在");
      const all = jobs(state);
      const same = all.find(
        (j) =>
          j.sourceUrl === parsed.sourceUrl &&
          j.categoryId === input.categoryId &&
          j.downloadAssets === downloadAssets &&
          !j.repairOfJobId &&
          j.status !== "failed",
      );
      if (
        same &&
        (same.status !== "completed" || (same.result && allDraftsExist(state, same.result)))
      ) {
        // An explicit reimport restores the deduplicated record to history.
        delete same.historyHiddenAt;
        return publicJob(same);
      }
      if (all.filter((j) => j.status === "queued" || j.status === "running").length >= MAX_PENDING)
        throw new SourceError("导入队列已满，请等待已有任务完成", 429);
      const job: StoredJob = {
        id: state.nextId++,
        sourceUrl: parsed.sourceUrl,
        categoryId: input.categoryId,
        downloadAssets,
        status: "queued",
        phase: "queued",
        progress: 0,
        createdAt: now(),
        updatedAt: now(),
        attempts: 0,
      };
      all.push(job);
      return publicJob(job);
    },
    [COLLECTION, "custom_category", "custom_template"],
  );
  kickTeeinblueJobs();
  return value;
}
export async function getTeeinblueJob(id: number): Promise<TeeinblueImportJob> {
  const value = await accessState(
    false,
    (state) => {
      const job = jobs(state).find((j) => j.id === id);
      if (!job) throw new DomainError("记录不存在");
      return publicJob(job);
    },
    [COLLECTION],
  );
  kickTeeinblueJobs();
  return value;
}
export async function listTeeinblueJobs() {
  const items = await accessState(
    false,
    (state) =>
      jobs(state)
        .filter((job) => !job.historyHiddenAt)
        .sort((a, b) => b.id - a.id)
        .slice(0, 100)
        .map(publicJob),
    [COLLECTION],
  );
  kickTeeinblueJobs();
  return { items };
}

export async function clearTeeinblueJobHistory(id?: number) {
  return accessState(
    true,
    (state) => {
      const all = jobs(state);
      if (id !== undefined) {
        const job = all.find((entry) => entry.id === id);
        if (!job) throw new DomainError("记录不存在");
        if (job.status === "queued" || job.status === "running")
          throw new SourceError("进行中的任务不能删除", 409);
      }
      return { removedIds: archiveImportHistory(all, now(), id) };
    },
    [COLLECTION],
  );
}

export async function startTeeinblueRepair(originalId: number): Promise<TeeinblueImportJob> {
  const value = await accessState(
    true,
    (state) => {
      const all = jobs(state);
      const original = all.find(
        (j) =>
          j.id === originalId &&
          j.status === "completed" &&
          j.result &&
          !j.result.reused &&
          !j.repairOfJobId,
      );
      if (!original || !original.result) throw new DomainError("原导入任务不存在或未完成");
      if (
        !original.sourceFingerprint ||
        !original.sourceIdentity ||
        !allDraftsExist(state, original.result, true)
      )
        throw new DomainError("仅支持补全未发布的导入设计");
      const same = all.find(
        (j) => j.repairOfJobId === originalId && (j.status === "running" || j.status === "queued"),
      );
      if (same) return publicJob(same);
      if (all.filter((j) => j.status === "running" || j.status === "queued").length >= MAX_PENDING)
        throw new SourceError("导入队列已满，请稍后重试", 429);
      const job: StoredJob = {
        id: state.nextId++,
        sourceUrl: original.sourceUrl,
        categoryId: original.categoryId,
        downloadAssets: true,
        repairOfJobId: originalId,
        status: "queued",
        phase: "queued",
        progress: 0,
        createdAt: now(),
        updatedAt: now(),
        attempts: 0,
      };
      all.push(job);
      return publicJob(job);
    },
    [COLLECTION, "custom_template"],
  );
  kickTeeinblueJobs();
  return value;
}
