import { createBlobUrlFromNetworkFile } from "@pod/utils/file";
import { isLocalSongPreview } from "@pod/utils/music-metadata";
import classNames from "classnames";
import React, { useEffect, useRef, useState } from "react";
import { PlayIcon, SuspendIcon } from "@/components/icons/customization/music";
import styles from "./PlayButton.module.css";

const defaultDashoffset = 90;

export function PlayButton({
  src,
  isPlaying,
  onClick,
}: {
  src: string;
  isPlaying: boolean;
  onClick: () => void;
}) {
  const [loading, setLoading] = useState(false);
  const [duration, setDuration] = useState(0);
  const [playUrl, setPlayUrl] = useState<string | null>(null);
  const [dashoffset, setDashoffset] = useState(defaultDashoffset);
  const timerRef = useRef<NodeJS.Timeout | undefined>(undefined);

  useEffect(() => {
    if (isPlaying && duration) {
      new Promise<void>((resolve) => {
        const interval = 100;
        const step = (defaultDashoffset / duration) * (interval / 1000);
        timerRef.current = setInterval(() => {
          setDashoffset((prevState) => {
            if (prevState > step) {
              return prevState - step;
            }
            resolve();
            return defaultDashoffset;
          });
        }, interval);
      }).then(onClick);
    } else if (!isPlaying) {
      setPlayUrl(null);
    }

    return () => {
      clearInterval(timerRef.current);
      setDashoffset(defaultDashoffset);
    };
  }, [isPlaying, duration]);

  async function handleClick(e: React.UIEvent) {
    e.stopPropagation();

    if (!isLocalSongPreview(src)) {
      return;
    }

    if (isPlaying) {
      onClick();
    } else {
      setLoading(true);

      const url = await createBlobUrlFromNetworkFile(src);
      if (url) {
        setPlayUrl(url);
        onClick();
      }
      setLoading(false);
    }
  }

  /**
   * 销毁访问地址
   */
  useEffect(() => {
    return () => {
      if (playUrl) {
        URL.revokeObjectURL(playUrl);
      }
    };
  }, [playUrl]);

  return (
    <div
      className="relative flex h-[22px] w-[38px] cursor-pointer items-center justify-center rounded-[20px] text-[var(--color-text-muted,#9ca3af)]"
      style={{
        border: loading || isPlaying ? undefined : "1px solid var(--color-border, #e5e7eb)",
      }}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.target === e.currentTarget && (e.key === "Enter" || e.key === " ")) {
          e.preventDefault();
          e.stopPropagation();
          e.currentTarget.click();
        }
      }}
      onClick={handleClick}
    >
      {loading && (
        <svg
          viewBox="0 0 38 22"
          strokeLinecap="round"
          xmlns="http://www.w3.org/2000/svg"
          className="absolute! inset-0 size-full"
        >
          <rect
            x="1"
            y="1"
            width="36"
            height="20"
            rx="10"
            ry="10"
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
            ry="10"
            fill="none"
            strokeWidth="2"
            stroke="var(--color-text-muted, #9ca3af)"
            strokeLinecap="round"
            className={classNames(styles.ellipseRect, loading && styles.active)}
          />
        </svg>
      )}

      {isPlaying && (
        <svg
          viewBox="0 0 38 22"
          strokeLinecap="round"
          xmlns="http://www.w3.org/2000/svg"
          className="absolute! inset-0 size-full"
        >
          <rect
            x="1"
            y="1"
            width="36"
            height="20"
            rx="10"
            ry="10"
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
            ry="10"
            fill="none"
            stroke="var(--color-text-primary, #000)"
            strokeWidth="2"
            strokeDasharray="94.5"
            style={{ strokeDashoffset: dashoffset }}
          />
        </svg>
      )}

      {!isPlaying ? <PlayIcon /> : <SuspendIcon />}

      {playUrl && (
        <audio
          autoPlay
          src={playUrl}
          onLoadedMetadata={(e) => {
            setDuration(e.currentTarget.duration);
          }}
        />
      )}
    </div>
  );
}
