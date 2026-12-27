import { useFormContext } from "@pod/contexts/front/FormContext";
import { IArtworkSong } from "@pod/types/artwork";
import { formatDuration } from "@pod/utils/format";
import { isLocalSongCover, isLocalSongPreview } from "@pod/utils/music-metadata";
import { CloseCircleFilled } from "@ant-design/icons";
import { Row, Space } from "antd";
import classNames from "classnames";
import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { BlackGlue } from "@/components/icons/customization/music";
import { PlayButton } from "../PlayButton/PlayButton";
import styles from "./MusicPlayer.module.css";

interface MusicPlayerProps {
  song: IArtworkSong;
  playable?: boolean;
  showCover?: boolean;
  onRemove: () => void;
}

export function MusicPlayer(props: MusicPlayerProps) {
  const { song, playable = true, showCover = true } = props;
  const { direction } = useFormContext();
  const [playingPreview, setPlayingPreview] = useState<string>();
  const preview = playable && isLocalSongPreview(song.preview_url) ? song.preview_url : undefined;
  const cover = showCover && isLocalSongCover(song.album) ? song.album : undefined;

  const isPlaying = Boolean(preview && playingPreview === preview);

  return (
    <Row
      wrap={false}
      dir={direction}
      align={"middle"}
      className="relative rounded-[6px] border border-[var(--color-border,#d1d5db)] bg-[var(--color-bg,#fff)] py-2.5 ps-4 pe-3 transition-all duration-200 hover:bg-[var(--color-bg-secondary,#f5f5f5)]"
    >
      <div className="flex-1 overflow-hidden">
        <SongTitle text={song.name} />
        <div
          className={
            "text-ellipsis text-[12px] font-normal text-[var(--color-text-secondary,#6b7280)]"
          }
        >
          {song.artists}
        </div>
        <div
          className={
            "text-ellipsis text-[12px] font-normal text-[var(--color-text-secondary,#6b7280)]"
          }
        >
          {song.album_name || "Unknown release"}
        </div>
        {song.source === "manual" && (
          <div className="text-[12px] font-normal text-[var(--color-text-secondary,#6b7280)]">
            Manually entered
          </div>
        )}
        {(song.track_id || song.release_id || song.recording_id) && (
          <div
            className="text-[12px] font-normal text-[var(--color-text-secondary,#6b7280)]"
            title={song.track_id || song.release_id || song.recording_id}
          >
            Version {(song.track_id || song.release_id || song.recording_id)!.slice(0, 8)}
          </div>
        )}
        <Space style={{ marginTop: 20 }}>
          {preview && (
            <PlayButton
              src={preview}
              isPlaying={isPlaying}
              onPlayingChange={(playing) => setPlayingPreview(playing ? preview : undefined)}
            />
          )}
          <div className="text-[12px] font-normal text-[var(--color-text-secondary,#6b7280)]">
            {song.duration_ms == null
              ? "Unknown duration"
              : formatDuration(song.duration_ms / 1000)}
          </div>
        </Space>
      </div>
      {cover && <Phonograph coverUrl={cover} isPlaying={isPlaying} />}

      <button
        type="button"
        aria-label="Remove selected song"
        className="absolute! -end-1.5 -top-1.5 size-5 cursor-pointer rounded-full border-0 bg-[var(--color-bg,#fff)] p-0 text-[var(--color-text-secondary,#6b7280)] transition-all duration-200 hover:text-[var(--color-text-muted,#9ca3af)]"
        onClick={props.onRemove}
      >
        <CloseCircleFilled aria-hidden="true" style={{ fontSize: "20px" }} />
      </button>
    </Row>
  );
}

function SongTitle({ text }: { text: string }) {
  const { direction } = useFormContext();
  const containerRef = useRef<HTMLDivElement>(null);
  const textRef = useRef<HTMLSpanElement>(null);
  const [overflowing, setOverflowing] = useState(false);

  useEffect(() => {
    const container = containerRef.current;
    const title = textRef.current;
    if (!container || !title) return;
    const measure = () => setOverflowing(title.offsetWidth > container.clientWidth);
    measure();
    if (!window.ResizeObserver) return;
    const observer = new ResizeObserver(measure);
    observer.observe(container);
    observer.observe(title);
    return () => observer.disconnect();
  }, [text]);

  return (
    <div
      className={styles.SongTitle + " relative w-full overflow-hidden whitespace-nowrap"}
      ref={containerRef}
      dir={direction}
    >
      <div
        className={classNames(
          "inline-block whitespace-nowrap text-[22px] leading-8 font-black text-[var(--color-text-primary,#222)]",
          overflowing && styles.scrollingTitle,
        )}
      >
        <span ref={textRef} className="inline-block">
          {text}
        </span>
        {overflowing && (
          <span aria-hidden="true" style={{ marginInlineStart: 40 }}>
            {text}
          </span>
        )}
      </div>
    </div>
  );
}

interface PhonographProps {
  coverUrl: string;
  isPlaying: boolean;
}

function Phonograph({ coverUrl, isPlaying }: PhonographProps) {
  const { direction } = useFormContext();

  return (
    <div
      className={
        styles.Phonograph + " relative ms-2.5 flex size-[114px] items-center justify-center"
      }
      dir={direction}
    >
      <BlackGlue style={{ position: "absolute" }} />

      <div>
        <Image
          className={classNames(
            styles.coverImg,
            "size-20 rounded-full bg-black object-contain",
            isPlaying && styles.active,
          )}
          src={coverUrl}
          width={80}
          height={80}
          alt=""
        />
      </div>
    </div>
  );
}
