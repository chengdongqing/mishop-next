import { Size } from "@pod/types/common";
import { useMemo } from "react";

/**
 * 计算容器大小和边距
 */
export function useCanvasBoundingRect(
  containerSize: Size | undefined,
  artworkSize: Size | undefined,
  zoom: number,
) {
  // 宽高
  const size = useMemo(
    () => ({
      width: artworkSize ? artworkSize.width * zoom : undefined,
      height: artworkSize ? artworkSize.height * zoom : undefined,
    }),
    [artworkSize, zoom],
  );

  // 边距
  const margin = useMemo(() => {
    let left = 50,
      top = 50;

    if (containerSize && artworkSize) {
      if (containerSize.width - 100 > artworkSize.width * zoom) {
        left = (containerSize.width - artworkSize.width * zoom) / 2;
      }
      if (containerSize.height - 100 > artworkSize.height * zoom) {
        top = (containerSize.height - artworkSize.height * zoom) / 2;
      }
    }

    return {
      left,
      top,
    };
  }, [containerSize, artworkSize, zoom]);

  return { size, margin };
}
