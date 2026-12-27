import { isLocalSongPreview } from "@pod/utils/music-metadata";
import React, { useEffect, useRef, useState } from "react";
import { PlayIcon, SuspendIcon } from "@/components/icons/customization/music";
import styles from "./PlayButton.module.css";

const defaultDashoffset = 90;

export function PlayButton(props: {
  src: string;
  isPlaying: boolean;
  onPlayingChange: (playing: boolean) => void;
}) {
  return isLocalSongPreview(props.src) ? <LocalPreview key={props.src} {...props} /> : null;
}

function LocalPreview({
  src,
  isPlaying,
  onPlayingChange,
}: {
  src: string;
  isPlaying: boolean;
  onPlayingChange: (playing: boolean) => void;
}) {
  const audioRef = useRef<HTMLAudioElement>(null);
  const attempt = useRef({ generation: 0 });
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const [dashoffset, setDashoffset] = useState(defaultDashoffset);

  useEffect(() => {
    const audio = audioRef.current;
    if (!isPlaying && audio) {
      attempt.current.generation++;
      if (!audio.paused) audio.pause();
    }
  }, [isPlaying]);

  useEffect(() => {
    const audio = audioRef.current;
    const playback = attempt.current;
    return () => {
      playback.generation++;
      if (audio && !audio.paused) audio.pause();
    };
  }, []);

  function stop(error = false) {
    attempt.current.generation++;
    const audio = audioRef.current;
    if (audio && !audio.paused) audio.pause();
    setLoading(false);
    setFailed(error);
    onPlayingChange(false);
  }

  async function handleClick(event: React.MouseEvent<HTMLButtonElement>) {
    event.stopPropagation();
    const audio = audioRef.current;
    if (!audio) return;
    if (isPlaying) {
      stop();
      return;
    }

    const currentAttempt = ++attempt.current.generation;
    setLoading(true);
    setFailed(false);
    setDashoffset(defaultDashoffset);
    onPlayingChange(true);
    try {
      if (audio.error) audio.load();
      audio.currentTime = 0;
      await audio.play();
      if (attempt.current.generation === currentAttempt) setLoading(false);
    } catch {
      if (attempt.current.generation === currentAttempt) stop(true);
    }
  }

  return (
    <button
      type="button"
      aria-label={
        failed ? "Preview unavailable; retry" : isPlaying ? "Stop preview" : "Play preview"
      }
      title={failed ? "Preview unavailable; retry" : undefined}
      className="relative flex h-[22px] w-[38px] cursor-pointer items-center justify-center rounded-[20px] border-0 bg-transparent p-0 text-[var(--color-text-muted,#9ca3af)]"
      style={{
        border: isPlaying ? undefined : "1px solid var(--color-border, #e5e7eb)",
      }}
      onClick={(event) => void handleClick(event)}
    >
      {isPlaying && (
        <svg
          viewBox="0 0 38 22"
          strokeLinecap="round"
          xmlns="http://www.w3.org/2000/svg"
          className="absolute! inset-0 size-full"
          aria-hidden="true"
        >
          <rect
            x="1"
            y="1"
            width="36"
            height="20"
            rx="10"
            fill="none"
            strokeWidth="2"
            stroke="var(--color-border, #E5E7EB)"
          />
          <rect
            x="1"
            y="1"
            width="36"
            height="20"
            rx="10"
            fill="none"
            strokeWidth="2"
            stroke={
              loading ? "var(--color-text-muted, #9ca3af)" : "var(--color-text-primary, #000)"
            }
            className={loading ? styles.ellipseRect : undefined}
            strokeDasharray={loading ? undefined : "94.5"}
            style={loading ? undefined : { strokeDashoffset: dashoffset }}
          />
        </svg>
      )}

      {!isPlaying ? <PlayIcon /> : <SuspendIcon />}

      <audio
        ref={audioRef}
        src={src}
        preload="none"
        onEnded={() => isPlaying && stop()}
        onError={() => isPlaying && stop(true)}
        onTimeUpdate={({ currentTarget: audio }) => {
          if (Number.isFinite(audio.duration) && audio.duration > 0) {
            const remaining = Math.max(0, 1 - audio.currentTime / audio.duration);
            setDashoffset(defaultDashoffset * remaining);
          }
        }}
      />
    </button>
  );
}
