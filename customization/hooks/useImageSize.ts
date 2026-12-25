import { Size } from "@pod/types/common";
import { loadImage } from "@pod/utils/file";
import { useEffect, useState } from "react";

export function useImageSize(src: string | undefined | null) {
  const [size, setSize] = useState<Size | undefined>();
  useEffect(() => {
    let canceled = false;
    if (!src) {
      setSize(undefined);
      return;
    }
    loadImage(src)
      .then((image) => {
        if (!canceled) setSize({ width: image.width, height: image.height });
      })
      .catch(() => {
        if (!canceled) setSize(undefined);
      });
    return () => {
      canceled = true;
    };
  }, [src]);
  return size;
}
