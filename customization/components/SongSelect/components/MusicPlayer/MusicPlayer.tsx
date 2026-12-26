import { useFormContext } from "@pod/contexts/front/FormContext";
import { IArtworkSong } from "@pod/types/artwork";
import { formatDuration } from "@pod/utils/format";
import { isLocalSongCover, isLocalSongPreview } from "@pod/utils/music-metadata";
import { CloseCircleFilled } from "@ant-design/icons";
import { Row, Space } from "antd";
import classNames from "classnames";
import { useEffect, useRef, useState } from "react";
import { BlackGlue } from "@/components/icons/customization/music";
import { PlayButton } from "../index";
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
  const [isPlaying, setIsPlaying] = useState(false);
  const preview = playable && isLocalSongPreview(song.preview_url) ? song.preview_url : undefined;
  const cover = showCover && isLocalSongCover(song.album) ? song.album : undefined;

  function togglePlay() {
    setIsPlaying((prevState) => !prevState);
  }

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
          {preview && <PlayButton src={preview} isPlaying={isPlaying} onClick={togglePlay} />}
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

interface SongTitleProps {
  text: string;
  spacing?: number;
}

function SongTitle({ text, spacing = 40 }: SongTitleProps) {
  const { direction } = useFormContext();

  const containerRef = useRef<HTMLDivElement | null>(null);
  const textRef = useRef<HTMLSpanElement | null>(null);

  const [width, setWidth] = useState(0);
  useEffect(() => {
    const containerWidth = containerRef.current?.getBoundingClientRect()?.width;
    const textWidth = textRef.current?.getBoundingClientRect()?.width;

    if (containerWidth && textWidth && textWidth > containerWidth) {
      setWidth(textWidth + spacing);
    }
  }, [text]);

  const [active, setActive] = useState(false);
  const intervalTimer = useRef<NodeJS.Timeout | undefined>(undefined);
  const timeoutTimer = useRef<NodeJS.Timeout | undefined>(undefined);

  useEffect(() => {
    if (!width) return;

    function setTimer() {
      setActive(true);
      timeoutTimer.current = setTimeout(() => {
        setActive(false);
      }, 5000);
    }

    timeoutTimer.current = setTimeout(() => {
      setTimer();
      intervalTimer.current = setInterval(setTimer, 6500);
    }, 1500);

    return () => {
      clearInterval(intervalTimer.current);
      clearTimeout(timeoutTimer.current);
    };
  }, [width]);

  return (
    <div
      className={styles.SongTitle + " relative w-full overflow-hidden whitespace-nowrap"}
      ref={containerRef}
      dir={direction}
    >
      <div
        className="inline-block whitespace-nowrap text-[22px] leading-8 font-black text-[var(--color-text-primary,#222)] will-change-transform"
        style={{
          transform: `translateX(${active ? (direction !== "rtl" ? -width : width) : 0}px)`,
          transition: active ? "transform 5s linear" : undefined,
        }}
      >
        <span ref={textRef}>{text}</span>
        {!!width && <span style={{ marginInlineStart: spacing }}>{text}</span>}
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
        <img
          className={classNames(
            styles.coverImg,
            "size-20 rounded-full bg-black object-contain",
            isPlaying && styles.active,
          )}
          src={coverUrl}
          alt={"track album"}
        />
      </div>
    </div>
  );
}
