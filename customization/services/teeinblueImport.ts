import * as rpc from "./rpc-actions";
import type { TeeinblueImportJob, TeeinblueJobInput } from "@pod/contracts/api/imports";
import { requestRpc, awaitRpc } from "@pod/utils/request";

export function enqueueTeeinblueImport(input: TeeinblueJobInput, signal?: AbortSignal) {
  return requestRpc<TeeinblueImportJob, TeeinblueImportJob>(
    () => rpc.startTeeinblueImport({ body: input }),
    (value) => value,
    { signal: signal },
  );
}

/** Poll failures should never create a notification every few seconds. */
export async function listTeeinblueJobs(signal?: AbortSignal): Promise<TeeinblueImportJob[]> {
  const body = await awaitRpc(() => rpc.listTeeinblueImports(), { signal });
  if (!body.ok) {
    const error = new Error(body.error.message);
    if (body.error.code === "UNAUTHORIZED") error.name = "Unauthorized";
    throw error;
  }
  return body.data.items;
}

export async function clearTeeinblueJobHistory(id?: number) {
  const response = await requestRpc<{ removedIds: number[] }, number[]>(
    () =>
      id === undefined
        ? rpc.clearTeeinblueImports()
        : rpc.deleteTeeinblueImport({ params: { id } }),
    (result) => result.removedIds,
  );
  return response.data ?? [];
}
