import "server-only";
import { ApiError } from "@pod/server/api/request-policy";
import { bool, integer, keys, object, string } from "@pod/server/api/validation";
import { SourceError } from "@pod/server/imports/teeinblue-source";
import {
  clearTeeinblueJobHistory,
  listTeeinblueJobs,
  startTeeinblueJob,
} from "@pod/server/imports/teeinblue-jobs";
import type { ApiErrorCode } from "@pod/contracts/api/v1";
function sourceFailure(error: unknown): never {
  if (error instanceof SourceError) {
    const code: ApiErrorCode =
      error.status === 429
        ? "TOO_MANY_REQUESTS"
        : error.status === 409
          ? "CONFLICT"
          : error.status === 413
            ? "PAYLOAD_TOO_LARGE"
            : error.status === 403
              ? "FORBIDDEN"
              : error.status >= 500
                ? "SERVICE_UNAVAILABLE"
                : "BAD_REQUEST";
    throw new ApiError(code, error.message, error.status);
  }
  throw error;
}
export async function startTeeinblueImport(raw: unknown) {
  const input = object(raw);
  keys(input, ["sourceUrl", "categoryId", "downloadAssets"]);
  try {
    return await startTeeinblueJob({
      sourceUrl: string(input.sourceUrl, "sourceUrl", 2048),
      categoryId: integer(input.categoryId, "categoryId"),
      downloadAssets:
        input.downloadAssets === undefined ? true : bool(input.downloadAssets, "downloadAssets"),
    });
  } catch (error) {
    sourceFailure(error);
  }
}

export async function listTeeinblueImports() {
  return listTeeinblueJobs();
}

export async function clearTeeinblueImports() {
  return clearTeeinblueJobHistory();
}

export async function deleteTeeinblueImport(id: number) {
  try {
    return await clearTeeinblueJobHistory(integer(id, "id"));
  } catch (error) {
    sourceFailure(error);
  }
}
