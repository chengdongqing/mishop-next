import { useImageSize } from "@pod/hooks/useImageSize";
import { Size } from "@pod/types/common";
import { useMemo } from "react";

export const useWindowSize = (imageUrl: string, defaultWidth = 100) => {
  const imageSize = useImageSize(imageUrl);
  const aspectRatio = useMemo(() => {
    if (!imageSize) return 1;

    return imageSize.height / imageSize.width;
  }, [imageSize]);

  return useMemo<Size>(() => {
    return {
      width: defaultWidth,
      height: defaultWidth * aspectRatio,
    };
  }, [aspectRatio]);
};
