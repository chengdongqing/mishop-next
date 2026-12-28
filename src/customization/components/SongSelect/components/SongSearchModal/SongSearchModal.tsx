import { useFormContext } from "@pod/contexts/front/FormContext";
import { useIsMobile } from "@pod/hooks/useMobile";
import { searchSongs } from "@pod/services/artwork";
import { IArtworkSong } from "@pod/types/artwork";
import { formatDuration } from "@pod/utils/format";
import {
  isLocalSongCover,
  isLocalSongPreview,
  type MusicCatalogInfo,
} from "@pod/utils/music-metadata";
import { LoadingOutlined, RightOutlined } from "@ant-design/icons";
import { Button, Input, InputNumber, Modal, Row, Space, Spin } from "antd";
import Image from "next/image";
import React, { useEffect, useId, useRef, useState } from "react";
import { BrokenDiscIcon } from "@/components/icons/customization/music";
import { SongSelectContext, useSongSelectContext } from "../SongSelectContext/SongSelectContext";
import { PlayButton } from "../PlayButton/PlayButton";
import { SearchInput } from "../SearchInput/SearchInput";
const resultText =
  "text-[12px] leading-[18px] font-normal text-[var(--color-text-secondary,#6b7280)]";
const emptyResult =
  "flex h-3/5 flex-col items-center justify-center pe-6 [&_svg]:fill-none [&_svg]:stroke-none";
const resultTip = "text-[14px] leading-[22px] font-medium text-[var(--color-text-muted,#9ca3af)]";

interface SongSearchModalProps {
  open?: boolean;
  placeholder?: string;
  onClose: () => void;
  onChange: (song: IArtworkSong) => void;
}

export const SongSearchModal = (props: SongSearchModalProps) => {
  const mobile = useIsMobile();
  return (
    <Modal
      open={!!props.open}
      title={<span className="sr-only">Song selection</span>}
      onCancel={props.onClose}
      footer={null}
      centered={!mobile}
      keyboard
      mask={{ closable: true }}
      destroyOnHidden
      width={mobile ? "100vw" : 440}
      style={mobile ? { top: 0, maxWidth: "100vw", margin: 0, paddingBottom: 0 } : undefined}
      styles={{
        container: {
          display: "flex",
          flexDirection: "column",
          height: mobile ? "100dvh" : "min(680px, calc(100dvh - 20px))",
          ...(mobile ? { borderRadius: 0 } : {}),
        },
        header: { minHeight: 28 },
        body: {
          display: "flex",
          flexDirection: "column",
          flex: "1 1 auto",
          minHeight: 0,
          overflow: "hidden",
        },
      }}
    >
      {props.open && (
        <SongSelectContext>
          <SongSearchPanel {...props} />
        </SongSelectContext>
      )}
    </Modal>
  );
};

interface SongSearchPanelProps {
  placeholder?: string;
  onChange: (song: IArtworkSong) => void;
}

interface SearchState {
  query: string;
  songs: IArtworkSong[];
  page: number;
  hasMore: boolean;
  loading: boolean;
  error: boolean;
  catalog?: MusicCatalogInfo;
}

const emptySearch: SearchState = {
  query: "",
  songs: [],
  page: 0,
  hasMore: false,
  loading: false,
  error: false,
};

function SongSearchPanel(props: SongSearchPanelProps) {
  const { direction } = useFormContext();
  const popular = useSongSelectContext();
  const [search, setSearch] = useState<SearchState>(emptySearch);
  const searchRequest = useRef<AbortController | null>(null);

  // 搜索关键词
  const [keyword, setKeyword] = useState("");
  const [manual, setManual] = useState(false);
  const scrollableRef = useRef<HTMLDivElement | null>(null);
  const isMobile = useIsMobile();

  // 当前正在播放的歌曲id
  const [playingSongId, setPlayingSongId] = useState<string | number | null>(null);

  useEffect(
    () => () => {
      searchRequest.current?.abort();
      searchRequest.current = null;
    },
    [],
  );

  async function requestPage(query: string, page: number) {
    if (page > 1 && searchRequest.current) return;
    searchRequest.current?.abort();
    const controller = new AbortController();
    searchRequest.current = controller;
    setSearch((previous) => ({
      ...(page === 1 ? { ...emptySearch, query } : previous),
      loading: true,
      error: false,
    }));
    try {
      const response = (
        await searchSongs(
          {
            search: query,
            page_size: isMobile ? 20 : 10,
            page,
          },
          controller.signal,
        )
      ).data;
      const res = response?.tracks;
      if (controller.signal.aborted || searchRequest.current !== controller) return;
      if (!res || !Array.isArray(res.items)) throw new Error("Invalid song search response");
      const songs = normalizeSongs(res.items);
      setSearch((previous) => ({
        query,
        songs: page === 1 ? songs : previous.songs.concat(songs),
        page,
        // An empty page must stop pagination even if metadata is inconsistent.
        hasMore: songs.length > 0 && res.total > page * res.page_size,
        loading: false,
        error: false,
        catalog: response?.catalog,
      }));
    } catch {
      if (controller.signal.aborted || searchRequest.current !== controller) return;
      setSearch((previous) => ({ ...previous, loading: false, error: true }));
    } finally {
      if (searchRequest.current === controller) searchRequest.current = null;
    }
  }

  function resetSearch() {
    searchRequest.current?.abort();
    searchRequest.current = null;
    setSearch(emptySearch);
    setPlayingSongId(null);
  }

  function handleConfirm() {
    if (scrollableRef.current) scrollableRef.current.scrollTop = 0;
    const query = keyword.trim();
    if (query) {
      setPlayingSongId(null);
      void requestPage(query, 1);
    } else {
      resetSearch();
    }
  }

  const showingSearch = Boolean(search.query);
  const songs = showingSearch ? search.songs : popular.songs;
  const loading = showingSearch ? search.loading : popular.loading;
  const error = showingSearch ? search.error : popular.error;
  const retry = showingSearch
    ? () => void requestPage(search.query, search.page + 1)
    : popular.retry;
  const catalog = showingSearch ? search.catalog : popular.catalog;

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden text-start" dir={direction}>
      <SearchInput
        value={keyword}
        placeholder={props.placeholder}
        onChange={(value) => {
          setKeyword(value);
          if (!value.trim()) resetSearch();
        }}
        onConfirm={handleConfirm}
      />
      <button
        type="button"
        className="mt-2.5 cursor-pointer self-end border-0 bg-transparent p-[5px] text-[var(--action-text,#1350de)] hover:underline"
        onClick={() => {
          setPlayingSongId(null);
          setManual((value) => !value);
        }}
      >
        {manual ? "Back to search" : "Enter song manually"}
      </button>
      {manual ? (
        <ManualSongForm onSelect={props.onChange} />
      ) : (
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
          <div className="mt-6 mb-3 text-[14px] leading-[22px] font-medium text-[var(--color-text-primary,#222)] [&_small]:block [&_small]:text-[12px] [&_small]:font-normal [&_small]:text-[var(--color-text-secondary,#6b7280)]">
            {showingSearch ? "Search Results" : "Available songs"}
            {catalog?.mode === "authorized_musicbrainz" ? (
              <small>MusicBrainz metadata · release versions may vary</small>
            ) : (
              <small>
                Local metadata catalog
                {catalog?.count != null ? " · " + catalog.count + " entries" : ""} · limited
                coverage
              </small>
            )}
          </div>
          <div
            ref={scrollableRef}
            className="flex-1 overflow-y-auto"
            onScroll={(e) => {
              if (showingSearch && !loading && !error) {
                onScroll(e, {
                  hasMore: search.hasMore,
                  loadMore: () => void requestPage(search.query, search.page + 1),
                });
              }
            }}
          >
            {songs.length > 0 ? (
              songs.map((item) => {
                return (
                  <SongItem
                    key={item.id}
                    {...item}
                    playingSongId={playingSongId}
                    onPlayingChange={(playing) =>
                      setPlayingSongId((current) =>
                        playing ? item.id : current === item.id ? null : current,
                      )
                    }
                    onSelect={() => props.onChange(item)}
                  />
                );
              })
            ) : loading ? (
              <LoadingMore />
            ) : !error ? (
              <NoResult message={showingSearch ? "No results found" : "No songs available"} />
            ) : null}
            {error && (
              <div className={emptyResult} role="alert">
                <div className={resultTip}>Unable to load songs. Please try again.</div>
                <Button onClick={retry}>Retry</Button>
              </div>
            )}
            {loading && songs.length > 0 && <LoadingMore />}
          </div>
        </div>
      )}
    </div>
  );
}

function ManualSongForm({ onSelect }: { onSelect: (song: IArtworkSong) => void }) {
  const formId = useId();
  const [name, setName] = useState("");
  const [artists, setArtists] = useState("");
  const [album, setAlbum] = useState("");
  const [duration, setDuration] = useState<number | null>(null);
  return (
    <div className="flex flex-1 flex-col gap-3 overflow-y-auto py-3 text-[var(--color-text-primary,#374151)] [&_label]:flex [&_label]:flex-col [&_label]:gap-1">
      <p>
        Manual entry is not a verified catalog recording. Song and artist are required; album and
        duration are optional.
      </p>
      <label htmlFor={formId + "-name"}>
        Song name
        <Input
          id={formId + "-name"}
          aria-label="Manual song name"
          value={name}
          maxLength={300}
          onChange={(e) => setName(e.target.value)}
        />
      </label>
      <label htmlFor={formId + "-artist"}>
        Artist
        <Input
          id={formId + "-artist"}
          aria-label="Manual artist"
          value={artists}
          maxLength={300}
          onChange={(e) => setArtists(e.target.value)}
        />
      </label>
      <label htmlFor={formId + "-album"}>
        Album
        <Input
          id={formId + "-album"}
          aria-label="Manual album"
          value={album}
          maxLength={300}
          onChange={(e) => setAlbum(e.target.value)}
        />
      </label>
      <label htmlFor={formId + "-duration"}>
        Duration (seconds)
        <InputNumber
          id={formId + "-duration"}
          aria-label="Manual duration in seconds"
          value={duration}
          min={0}
          max={86400}
          precision={0}
          onChange={setDuration}
        />
      </label>
      <Button
        type="primary"
        disabled={!name.trim() || !artists.trim()}
        onClick={() => {
          const id = "manual:" + crypto.randomUUID();
          onSelect({
            id,
            uri: id,
            source: "manual",
            name: name.trim(),
            artists: artists.trim(),
            album_name: album.trim(),
            duration_ms: duration == null ? null : duration * 1000,
          });
        }}
      >
        Select manually entered song
      </Button>
    </div>
  );
}

/**
 * 搜索的歌和推荐的歌，数据结构不一样，这里转为统一的结构
 */
function normalizeSongs(songs: IArtworkSong[]) {
  return songs.map((item) => {
    const song = { ...item };
    if (song.album && typeof song.album === "object") {
      const images = (song.album as { images?: { url: string }[] }).images || [];
      song.album = images[0]?.url;
      song.albumThumbnail = images[images.length - 1]?.url;
    }
    if (Array.isArray(song.artists)) {
      song.artists = song.artists.map((item) => item.name).join(", ");
    }
    return song;
  });
}

function onScroll(
  e: React.UIEvent<HTMLDivElement>,
  {
    hasMore,
    loadMore,
    threshold = 10,
  }: {
    hasMore: boolean;
    loadMore: () => void;
    threshold?: number;
  },
) {
  const { offsetHeight, scrollHeight, scrollTop } = e.currentTarget;
  if (scrollHeight - offsetHeight - scrollTop < threshold) {
    if (hasMore) {
      loadMore();
    }
  }
}

interface SongItemProps extends IArtworkSong {
  playingSongId: string | number | null;
  onPlayingChange: (playing: boolean) => void;
  onSelect: () => void;
}

function SongItem(props: SongItemProps) {
  const isPlaying = props.playingSongId === props.id;
  const cover = isLocalSongCover(props.albumThumbnail)
    ? props.albumThumbnail
    : isLocalSongCover(props.album)
      ? props.album
      : undefined;
  const preview = isLocalSongPreview(props.preview_url) ? props.preview_url : undefined;
  const duration =
    props.duration_ms == null ? "Unknown duration" : formatDuration(props.duration_ms / 1000);
  const version = props.track_id || props.release_id || props.recording_id;

  return (
    <Row
      wrap={false}
      align={"middle"}
      className="me-6 mb-3 min-h-20 cursor-pointer overflow-hidden rounded-[6px] border border-[var(--color-border,#e5e7eb)] pe-4 shadow-[0_1px_2px_rgba(0,0,0,0.05)] transition-all duration-300 hover:bg-[var(--color-bg-secondary,#f9fafb)]"
    >
      <button
        type="button"
        className="flex min-w-0 flex-1 cursor-pointer items-center border-0 bg-transparent text-start"
        onClick={props.onSelect}
        title={version || String(props.id)}
      >
        {cover ? (
          <Image alt="" src={cover} width={60} height={60} className="m-0 size-[60px] shrink-0" />
        ) : (
          <span
            aria-hidden="true"
            className="m-0 flex size-[60px] shrink-0 items-center justify-center bg-[var(--color-bg-secondary,#f3f4f6)] text-[24px] text-[var(--color-text-muted,#6b7280)]"
          >
            ♫
          </span>
        )}
        <div className="mx-3 overflow-hidden">
          <div
            className={
              "text-ellipsis text-[16px] leading-6 font-medium text-[var(--color-text-primary,#111827)]"
            }
          >
            {props.name}
          </div>
          <div className={resultText + " text-ellipsis"}>{props.artists}</div>
          <div className={resultText + " text-ellipsis"}>
            {props.album_name || "Unknown release"} · {duration}
            {props.release_date ? " · " + props.release_date : ""}
          </div>
          {version && (
            <div className={resultText + " text-ellipsis"}>Version {version.slice(0, 8)}</div>
          )}
        </div>
      </button>
      <Space size={16}>
        {preview && (
          <PlayButton src={preview} isPlaying={isPlaying} onPlayingChange={props.onPlayingChange} />
        )}
        <RightOutlined
          className="rtl:rotate-180"
          style={{ fontSize: "13px", color: "var(--color-text-secondary, #6b7280)" }}
        />
      </Space>
    </Row>
  );
}

function NoResult({ message }: { message: string }) {
  return (
    <div className={emptyResult}>
      <BrokenDiscIcon style={{ fontSize: "120px" }} />
      <div className={resultTip} role="status">
        {message}
      </div>
    </div>
  );
}

function LoadingMore() {
  return (
    <div
      className="flex min-h-[60px] items-center justify-center gap-2.5 text-[var(--color-text-secondary,#6b7280)]"
      role="status"
      aria-live="polite"
    >
      <Spin indicator={<LoadingOutlined style={{ fontSize: 30 }} spin />} />
      <span>Loading songs…</span>
    </div>
  );
}
