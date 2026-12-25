import type { TeeinblueJobStatus } from "../../contracts/api/imports";

// History is a presentation concern. Keep the original job for deduplication,
// asset denial tracking and repair, and never archive queued/running jobs.
export type ImportHistoryRow = {
  id: number;
  status: TeeinblueJobStatus;
  historyHiddenAt?: string;
};

export function archiveImportHistory(
  jobs: ImportHistoryRow[],
  time: string,
  id?: number,
): number[] {
  const removedIds: number[] = [];
  for (const job of jobs) {
    if (id !== undefined && job.id !== id) continue;
    if (job.historyHiddenAt || !["completed", "failed"].includes(job.status)) continue;
    job.historyHiddenAt = time;
    removedIds.push(job.id);
  }
  return removedIds;
}
