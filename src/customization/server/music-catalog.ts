import { createHmac, timingSafeEqual } from "node:crypto";
import { readFileSync, realpathSync, statSync } from "node:fs";
import path from "node:path";
import type { IArtworkSong } from "../types/artwork";
import {
  isLocalSongCover,
  isLocalSongPreview,
  songMetadataSnapshot,
  type MusicCatalogInfo,
} from "../utils/music-metadata.ts";
import { starterTracks } from "./music-starter.ts";

export class MusicCatalogError extends Error {}
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const date = /^\d{4}(?:-\d{2}(?:-\d{2})?)?$/;
type Obj = Record<string, unknown>;
type Entry = IArtworkSong & {
  id: string;
  source: "musicbrainz";
  recording_id: string;
  aliases: string[];
};
type SearchResult = {
  tracks: {
    items: IArtworkSong[];
    page_size: number;
    total: number;
    page: number;
  };
  catalog: MusicCatalogInfo;
};
const object = (value: unknown): Obj =>
  value && typeof value === "object" && !Array.isArray(value) ? (value as Obj) : {};
const str = (value: unknown, required = false) => {
  if ((value === undefined || value === null || value === "") && !required) return "";
  if (
    typeof value !== "string" ||
    value.length > 300 ||
    /[\u0000-\u001f\u007f]/.test(value) ||
    (required && !value.trim())
  )
    throw new MusicCatalogError("歌曲名称、歌手或专辑信息不合法");
  return value.trim();
};
const mbid = (value: unknown, required = false): string | undefined => {
  if ((value === undefined || value === null || value === "") && !required) return undefined;
  if (typeof value !== "string" || !uuid.test(value))
    throw new MusicCatalogError("歌曲元数据标识不合法");
  return value.toLowerCase();
};
function duration(value: unknown) {
  if (value === null || value === undefined) return null;
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 0 || value > 86400000)
    throw new MusicCatalogError("歌曲时长不合法");
  return value;
}
function releaseDate(value: unknown) {
  if (value == null || value === "") return undefined;
  if (typeof value !== "string" || !date.test(value))
    throw new MusicCatalogError("专辑发行日期不合法");
  return value;
}
function normalize(value: unknown): Entry {
  const row = object(value);
  const recording_id = mbid(row.recording_id, true)!;
  const release_id = mbid(row.release_id);
  const track_id = mbid(row.track_id);
  if (track_id && !release_id) throw new MusicCatalogError("曲目必须关联发行版本");
  const id = track_id
    ? "mb:track:" + track_id
    : "mb:recording:" + recording_id + (release_id ? ":" + release_id : "");
  return {
    id,
    source: "musicbrainz",
    recording_id,
    release_id,
    track_id,
    name: str(row.name, true),
    artists: str(row.artists, true),
    album_name: str(row.album_name),
    release_date: releaseDate(row.release_date),
    duration_ms: duration(row.duration_ms),
    uri: id.replace(/^mb:/, "musicbrainz:"),
    aliases: Array.isArray(row.aliases) ? row.aliases.slice(0, 20).map((v) => str(v)) : [],
  };
}
const clean = ({ aliases: _aliases, ...song }: Entry): IArtworkSong => song;
const searchable = (s: string) => s.normalize("NFKD").replace(/\p{M}/gu, "").toLocaleLowerCase();
const starter = starterTracks.map(normalize);

function existingAsset(value: unknown, type: "preview" | "cover", root: string) {
  if (!(type === "preview" ? isLocalSongPreview(value) : isLocalSongCover(value))) return undefined;
  try {
    const base = realpathSync(root);
    const file = realpathSync(path.join(base, path.basename(value as string)));
    if (path.dirname(file) === base && statSync(file).isFile()) return value as string;
  } catch {}
  return undefined;
}

interface Options {
  file?: () => string | undefined;
  apiUrl?: () => string | undefined;
  authorized?: () => boolean;
  userAgent?: () => string | undefined;
  secret?: () => string | undefined;
  fetcher?: typeof fetch;
  assetRoot?: string;
}

export function createMusicCatalog(options: Options = {}) {
  const file = options.file || (() => process.env.POD_MUSIC_CATALOG_FILE);
  const apiUrl = options.apiUrl || (() => process.env.POD_MUSICBRAINZ_API_URL);
  const authorized =
    options.authorized || (() => process.env.POD_MUSICBRAINZ_AUTHORIZED === "true");
  const userAgent = options.userAgent || (() => process.env.POD_MUSICBRAINZ_USER_AGENT);
  const secret =
    options.secret ||
    (() => process.env.POD_MUSIC_METADATA_SECRET || process.env.POD_SESSION_SECRET);
  const fetcher = options.fetcher || fetch;
  const assetRoot = options.assetRoot || path.join(process.cwd(), "public", "pod-music");
  let imported: { key: string; entries: Entry[] } | undefined;
  const cache = new Map<string, { until: number; result: SearchResult }>();
  let pending = false;
  let lastRequest = 0;

  function local() {
    const filename = file();
    if (!filename) return starter;
    try {
      const info = statSync(filename);
      if (!info.isFile() || info.size > 64 * 1024 * 1024) throw new Error("file size");
      const key = filename + ":" + info.mtimeMs + ":" + info.size;
      if (imported?.key === key) return imported.entries;
      const raw = JSON.parse(readFileSync(filename, "utf8"));
      const list = Array.isArray(raw) ? raw : object(raw).tracks;
      if (!Array.isArray(list) || list.length > 150000) throw new Error("invalid catalog");
      const entries = new Map(starter.map((track) => [track.id, track]));
      for (const value of list) {
        const song = normalize(value);
        const row = object(value);
        // Asset links only from the explicitly configured local file, and
        // only if the authorized local file actually exists. Never from MB.
        song.preview_url = existingAsset(row.preview_url, "preview", assetRoot);
        song.album = existingAsset(row.album_cover_url, "cover", assetRoot);
        entries.set(song.id, song);
      }
      imported = { key, entries: Array.from(entries.values()) };
      return imported.entries;
    } catch {
      throw new MusicCatalogError("本地歌曲目录无效，请检查配置文件和数据格式");
    }
  }
  function localInfo(count: number): MusicCatalogInfo {
    return { mode: "local", limited: true, count };
  }
  function localSong(entry: Entry) {
    const song = clean(entry);
    song.preview_url = existingAsset(song.preview_url, "preview", assetRoot);
    song.album = existingAsset(song.album, "cover", assetRoot);
    return song;
  }
  function pageOf(rows: Entry[], page: number, pageSize: number): SearchResult {
    return {
      tracks: {
        items: rows.slice((page - 1) * pageSize, page * pageSize).map(localSong),
        page_size: pageSize,
        total: rows.length,
        page,
      },
      catalog: localInfo(local().length),
    };
  }
  function sign(song: IArtworkSong) {
    const key = secret();
    if (!key || key.length < 16) throw new MusicCatalogError("需配置歌曲元数据签名密钥");
    return createHmac("sha256", key)
      .update("pod-music-v1:" + JSON.stringify(songMetadataSnapshot(song)))
      .digest("base64url");
  }
  function verified(song: IArtworkSong, token: unknown) {
    if (typeof token !== "string" || !/^[\w-]{43}$/.test(token)) return false;
    try {
      return timingSafeEqual(Buffer.from(token), Buffer.from(sign(song)));
    } catch {
      return false;
    }
  }
  function recommended() {
    const tracks = local();
    return {
      list: tracks.slice(0, 12).map(localSong),
      catalog: localInfo(tracks.length),
    };
  }
  async function search(input: Obj, signal?: AbortSignal): Promise<SearchResult> {
    const query = typeof input.search === "string" ? input.search.trim() : "";
    if (query.length > 160) throw new MusicCatalogError("搜索关键词过长");
    const pageSize = Math.min(25, Math.max(1, Math.floor(Number(input.page_size) || 10)));
    const page = Math.min(1000, Math.max(1, Math.floor(Number(input.page) || 1)));
    if (!query || !apiUrl()) {
      const terms = searchable(query).split(/\s+/).filter(Boolean);
      const matches = local().filter((song) => {
        const haystack = searchable(
          [
            song.name,
            song.artists,
            song.album_name,
            song.id,
            song.recording_id,
            song.release_id,
            song.track_id,
            ...song.aliases,
          ].join(" "),
        );
        return terms.every((term) => haystack.includes(term));
      });
      return pageOf(matches, page, pageSize);
    }
    // A configured URL alone is not authorization to make commercial API calls.
    if (!authorized())
      throw new MusicCatalogError("尚未授权在线歌曲元数据服务；可使用本地目录或手工录入");
    const agent = userAgent();
    if (!agent || /[\r\n]/.test(agent))
      throw new MusicCatalogError("需配置音乐元数据服务的联系标识");
    const key = secret();
    if (!key || key.length < 16) throw new MusicCatalogError("需配置歌曲元数据签名密钥");
    let url: URL;
    try {
      const base = new URL(apiUrl()!);
      if (
        base.username ||
        base.password ||
        base.search ||
        base.hash ||
        !base.pathname.endsWith("/ws/2/") ||
        (base.protocol !== "https:" &&
          !(
            base.protocol === "http:" && ["127.0.0.1", "[::1]", "localhost"].includes(base.hostname)
          ))
      )
        throw new Error("invalid endpoint");
      url = new URL("recording", base);
    } catch {
      throw new MusicCatalogError("音乐元数据服务地址无效");
    }
    const terms = query
      .split(/\s+/)
      .slice(0, 12)
      .map((term) => {
        const escaped = term.replace(/["\\]/g, "\\$&");
        return (
          '(recording:"' + escaped + '" OR artist:"' + escaped + '" OR release:"' + escaped + '")'
        );
      });
    url.search = new URLSearchParams({
      query: terms.join(" AND "),
      fmt: "json",
      limit: String(pageSize),
      offset: String((page - 1) * pageSize),
    }).toString();
    const cacheKey = url.toString();
    const cached = cache.get(cacheKey);
    if (cached && cached.until > Date.now()) return cached.result;
    if (pending || Date.now() - lastRequest < 1000)
      throw new MusicCatalogError("歌曲元数据查询过于频繁，请稍后重试");
    pending = true;
    lastRequest = Date.now();
    try {
      const timeout = AbortSignal.timeout(7000);
      const response = await fetcher(url, {
        headers: { Accept: "application/json", "User-Agent": agent },
        redirect: "error",
        cache: "no-store",
        signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
      });
      if (!response.ok || !response.body) throw new Error("upstream");
      const reader = response.body.getReader();
      const chunks: Uint8Array[] = [];
      let size = 0;
      try {
        for (;;) {
          const chunk = await reader.read();
          if (chunk.done) break;
          size += chunk.value.length;
          if (size > 2 * 1024 * 1024) throw new Error("oversized response");
          chunks.push(chunk.value);
        }
      } finally {
        await reader.cancel().catch(() => {});
      }
      const payload = object(JSON.parse(Buffer.concat(chunks).toString("utf8")));
      if (!Array.isArray(payload.recordings) || typeof payload.count !== "number")
        throw new Error("invalid payload");
      const items = new Map<string, IArtworkSong>();
      for (const raw of payload.recordings.slice(0, pageSize)) {
        const rec = object(raw);
        const artists = Array.isArray(rec["artist-credit"])
          ? rec["artist-credit"]
              .map((credit) => {
                const c = object(credit);
                return String(c.name || object(c.artist).name || "") + String(c.joinphrase || "");
              })
              .join("")
          : "";
        const releases =
          Array.isArray(rec.releases) && rec.releases.length ? rec.releases.slice(0, 8) : [{}];
        for (const rawRelease of releases) {
          const release = object(rawRelease);
          try {
            const song = clean(
              normalize({
                name: rec.title,
                artists,
                recording_id: rec.id,
                release_id: release.id,
                album_name: release.title,
                release_date: release.date,
                duration_ms: rec.length,
              }),
            );
            // No audio, image, external links or provider response bodies are copied.
            song.selection_token = sign(song);
            items.set(String(song.id), song);
          } catch {}
        }
      }
      const result: SearchResult = {
        tracks: {
          items: Array.from(items.values()),
          total: Math.max(0, Math.floor(payload.count)),
          page_size: pageSize,
          page,
        },
        catalog: { mode: "authorized_musicbrainz", limited: false },
      };
      cache.set(cacheKey, { until: Date.now() + 5 * 60_000, result });
      if (cache.size > 100) cache.delete(cache.keys().next().value!);
      return result;
    } catch {
      throw new MusicCatalogError("在线歌曲元数据暂不可用，可重试或手工录入");
    } finally {
      pending = false;
    }
  }
  function validateSelection(value: unknown) {
    if (value != null && (typeof value !== "object" || Array.isArray(value)))
      throw new MusicCatalogError("歌曲元数据格式无效");
    const row = object(value);
    if (!Object.keys(row).length) return undefined;
    if (row.source === "manual") {
      if (
        typeof row.id !== "string" ||
        !row.id.startsWith("manual:") ||
        !uuid.test(row.id.slice(7)) ||
        row.uri !== row.id ||
        row.recording_id ||
        row.release_id ||
        row.track_id
      )
        throw new MusicCatalogError("手工歌曲标识不合法");
      return songMetadataSnapshot({
        id: row.id,
        uri: row.id,
        source: "manual",
        name: str(row.name, true),
        artists: str(row.artists, true),
        album_name: str(row.album_name),
        duration_ms: duration(row.duration_ms),
      });
    }
    if (row.source !== "musicbrainz") throw new MusicCatalogError("请选择有效的歌曲元数据");
    const song = clean(normalize(row));
    if (song.id !== row.id || song.uri !== row.uri)
      throw new MusicCatalogError("歌曲版本标识不合法");
    // Remote results carry an authenticated metadata snapshot. Local results
    // are checked against the actual authorized offline catalog.
    if (verified(song, row.selection_token)) return songMetadataSnapshot(song);
    const original = local().find((item) => item.id === song.id);
    if (
      !original ||
      JSON.stringify(songMetadataSnapshot(song)) !== JSON.stringify(songMetadataSnapshot(original))
    )
      throw new MusicCatalogError("歌曲元数据无效或目录已更新，请重新选择");
    return songMetadataSnapshot(original);
  }
  return { recommended, search, validateSelection };
}

export const musicCatalog = createMusicCatalog();
