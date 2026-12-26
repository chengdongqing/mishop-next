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
    <Row wrap={false} dir={direction} align={"middle"} className={styles.MusicPlayer}>
      <div className={styles.content}>
        <SongTitle text={song.name} />
        <div className={classNames(styles.artist, "text-ellipsis")}>{song.artists}</div>
        <div className={classNames(styles.artist, "text-ellipsis")}>
          {song.album_name || "Unknown release"}
        </div>
        {song.source === "manual" && <div className={styles.artist}>Manually entered</div>}
        {(song.track_id || song.release_id || song.recording_id) && (
          <div
            className={styles.artist}
            title={song.track_id || song.release_id || song.recording_id}
          >
            Version {(song.track_id || song.release_id || song.recording_id)!.slice(0, 8)}
          </div>
        )}
        <Space style={{ marginTop: 20 }}>
          {preview && <PlayButton src={preview} isPlaying={isPlaying} onClick={togglePlay} />}
          <div className={styles.duration}>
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
        className={styles.removeBtn}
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
    <div className={styles.SongTitle} ref={containerRef} dir={direction}>
      <div
        className={styles.scroller}
        style={{
          transform: `translateX(${active ? (direction !== "rtl" ? -width : width) : 0}px)`,
          transition: active ? "transform 5s linear" : undefined,
        }}
      >
        <span ref={textRef}>{text}</span>
        {!!width && <span style={{ marginLeft: spacing }}>{text}</span>}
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
    <div className={styles.Phonograph} dir={direction}>
      <BlackGlue style={{ position: "absolute" }} />

      <div>
        <img
          className={classNames(styles.coverImg, isPlaying && styles.active)}
          src={coverUrl}
          alt={"track album"}
        />
      </div>
    </div>
  );
}
