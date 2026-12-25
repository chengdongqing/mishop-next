import type { IArtworkSong } from "@pod/types/artwork";

export interface MusicCatalogInfo {
  mode: "local" | "authorized_musicbrainz";
  count?: number;
  limited: boolean;
}

// Only a deliberately supplied, same-origin file can be a cover or playable
// preview. Metadata provider URLs and legacy third-party preview URLs are not.
export const isLocalSongPreview = (value: unknown): value is string =>
  typeof value === "string" &&
  /^\/pod-music\/[a-zA-Z0-9_-][a-zA-Z0-9_.-]{0,150}\.(mp3|wav|ogg|m4a|aac|flac)$/i.test(value);

export const isLocalSongCover = (value: unknown): value is string =>
  typeof value === "string" &&
  /^\/pod-music\/[a-zA-Z0-9_-][a-zA-Z0-9_.-]{0,150}\.(png|jpe?g|webp)$/i.test(value);

export function songMetadataSnapshot(song: IArtworkSong) {
  return {
    id: song.id,
    source: song.source,
    recording_id: song.recording_id,
    release_id: song.release_id,
    track_id: song.track_id,
    name: song.name,
    artists: song.artists,
    album_name: song.album_name || "",
    release_date: song.release_date,
    duration_ms: song.duration_ms,
    duration: song.duration_ms == null ? null : song.duration_ms / 1000,
    uri: song.uri,
  };
}
