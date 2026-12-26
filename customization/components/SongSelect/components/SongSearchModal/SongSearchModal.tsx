import { FullScreenModal } from "@pod/components/FullScreenModal/FullScreenModal";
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
import { CloseCircleFilled, LoadingOutlined, RightOutlined } from "@ant-design/icons";
import { useSize } from "ahooks";
import { Button, Input, InputNumber, Row, Space, Spin } from "antd";
import classNames from "classnames";
import React, { useEffect, useRef, useState } from "react";
import { BrokenDiscIcon } from "@/components/icons/customization/music";
import { SongSelectContext, useSongSelectContext } from "../SongSelectContext/SongSelectContext";
import { PlayButton } from "../PlayButton/PlayButton";
import { SearchInput } from "../SearchInput/SearchInput";
import styles from "./SongSearchModal.module.css";

interface SongSearchModalProps {
  open?: boolean;
  placeholder?: string;
  onClose: () => void;
  onChange: (song: IArtworkSong) => void;
}

export const SongSearchModal = (props: SongSearchModalProps) => {
  return (
    <FullScreenModal
      open={props.open}
      onClose={props.onClose}
      closeOnEscapeFromInput
      className={styles.SongSearchModal}
      role="dialog"
      aria-modal="true"
      aria-label="Song selection"
      onClick={(e) => {
        if (e.currentTarget === e.target) props.onClose();
      }}
    >
      <SongSelectContext>
        <SongSearchPanel {...props} />
      </SongSelectContext>
    </FullScreenModal>
  );
};

interface SongSearchPanelProps {
  placeholder?: string;
  onClose: () => void;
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
  }

  function handleConfirm() {
    if (scrollableRef.current) scrollableRef.current.scrollTop = 0;
    const query = keyword.trim();
    if (query) {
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

  const containerRef = useRef<HTMLDivElement | null>(null);
  // 容器宽高
  const size = useSize(containerRef);

  return (
    <div
      className={styles.SongSearchPanel}
      style={{ direction }}
      ref={containerRef}
      dir={direction}
    >
      <div className={styles.wrapper} style={isMobile ? size : undefined}>
        <PanelHeader onClose={props.onClose} />
        <SearchInput
          autoFocus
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
          className={styles.manualButton}
          onClick={() => setManual((value) => !value)}
        >
          {manual ? "Back to search" : "Enter song manually"}
        </button>
        {manual ? (
          <ManualSongForm onSelect={props.onChange} />
        ) : (
          <div className={styles.listWrapper}>
            <div className={styles.listTitle}>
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
              className={styles.scrollable}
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
                      onPlay={() => setPlayingSongId(item.id)}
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
                <div className={styles.NoResult} role="alert">
                  <div className={styles.tips}>Unable to load songs. Please try again.</div>
                  <Button onClick={retry}>Retry</Button>
                </div>
              )}
              {loading && songs.length > 0 && <LoadingMore />}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function ManualSongForm({ onSelect }: { onSelect: (song: IArtworkSong) => void }) {
  const [name, setName] = useState("");
  const [artists, setArtists] = useState("");
  const [album, setAlbum] = useState("");
  const [duration, setDuration] = useState<number | null>(null);
  return (
    <div className={styles.manualForm}>
      <p>
        Manual entry is not a verified catalog recording. Song and artist are required; album and
        duration are optional.
      </p>
      <label>
        Song name
        <Input
          aria-label="Manual song name"
          value={name}
          maxLength={300}
          onChange={(e) => setName(e.target.value)}
        />
      </label>
      <label>
        Artist
        <Input
          aria-label="Manual artist"
          value={artists}
          maxLength={300}
          onChange={(e) => setArtists(e.target.value)}
        />
      </label>
      <label>
        Album
        <Input
          aria-label="Manual album"
          value={album}
          maxLength={300}
          onChange={(e) => setAlbum(e.target.value)}
        />
      </label>
      <label>
        Duration (seconds)
        <InputNumber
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
  onPlay: () => void;
  onSelect: () => void;
}

function SongItem(props: SongItemProps) {
  const { playingSongId } = props;
  const [isPlaying, setIsPlaying] = useState(false);

  function togglePlay() {
    setIsPlaying((prevState) => !prevState);
  }

  function handlePlay() {
    props.onPlay();
    togglePlay();
  }

  useEffect(() => {
    if (playingSongId !== props.id && isPlaying) {
      togglePlay();
    }
  }, [playingSongId]);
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
    <Row wrap={false} align={"middle"} className={styles.SongItem}>
      <button
        type="button"
        className={styles.left}
        onClick={props.onSelect}
        title={version || String(props.id)}
      >
        {cover ? (
          <img alt="" src={cover} className={styles.coverImage} />
        ) : (
          <span aria-hidden="true" className={styles.coverPlaceholder}>
            ♫
          </span>
        )}
        <div className={styles.content}>
          <div className={classNames(styles.title, "text-ellipsis")}>{props.name}</div>
          <div className={classNames(styles.artist, "text-ellipsis")}>{props.artists}</div>
          <div className={classNames(styles.artist, "text-ellipsis")}>
            {props.album_name || "Unknown release"} · {duration}
            {props.release_date ? " · " + props.release_date : ""}
          </div>
          {version && (
            <div className={classNames(styles.version, "text-ellipsis")}>
              Version {version.slice(0, 8)}
            </div>
          )}
        </div>
      </button>
      <Space size={16} className={styles.right}>
        {preview && <PlayButton src={preview} isPlaying={isPlaying} onClick={handlePlay} />}
        <RightOutlined
          className={styles.arrowIcon}
          style={{ fontSize: "13px", color: "rgb(107, 114, 128)" }}
        />
      </Space>
    </Row>
  );
}

function PanelHeader(props: { onClose: () => void }) {
  return (
    <Row justify={"end"} className={styles.PanelHeader}>
      <button
        type="button"
        className={styles.closeBtn}
        onClick={props.onClose}
        aria-label="Close song picker"
      >
        <CloseCircleFilled aria-hidden="true" style={{ fontSize: "20px" }} />
      </button>
    </Row>
  );
}

function NoResult({ message }: { message: string }) {
  return (
    <div className={styles.NoResult}>
      <BrokenDiscIcon style={{ fontSize: "120px" }} />
      <div className={styles.tips} role="status">
        {message}
      </div>
    </div>
  );
}

function LoadingMore() {
  return (
    <div className={styles.LoadingMore} role="status" aria-live="polite">
      <Spin indicator={<LoadingOutlined style={{ fontSize: 30 }} spin />} />
      <span>Loading songs…</span>
    </div>
  );
}
