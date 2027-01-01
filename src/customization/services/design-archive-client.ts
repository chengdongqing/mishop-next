import { designArchiveResponseFilename } from "@pod/utils/design-archive-filename";

export const archiveEndpoint = "/api/admin/customization/design-archive";

export async function archiveError(response: Response) {
  const body: unknown = await response.json().catch(() => null);
  if (
    body &&
    typeof body === "object" &&
    "error" in body &&
    body.error &&
    typeof body.error === "object" &&
    "message" in body.error &&
    typeof body.error.message === "string"
  )
    return new Error(body.error.message);
  return new Error();
}

export async function exportArtwork(id: number, currentName?: string) {
  const response = await fetch(archiveEndpoint + "?artworkId=" + id);
  if (!response.ok) throw await archiveError(response);
  return {
    name: designArchiveResponseFilename(
      id,
      currentName,
      response.headers.get("Content-Disposition"),
    ),
    blob: await response.blob(),
  };
}
