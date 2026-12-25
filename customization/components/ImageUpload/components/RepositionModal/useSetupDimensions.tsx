import { IArtworkLayer } from "@pod/types/artwork";
import { loadImage } from "@pod/utils/file";
import { useEffect } from "react";

export function useSetupDimensions(
  layer: IArtworkLayer | undefined,
  enabled = true,
  onChange?: () => void,
) {
  useEffect(() => {
    if (!layer?.__uploaded_url || layer.tools.__width !== undefined || !enabled) {
      return;
    }

    loadImage(layer.__uploaded_url).then((image) => {
      const { tools } = layer;
      if (layer.tools.__width !== undefined) {
        return;
      }

      const containerRatio = tools.width / tools.height;
      const imageRatio = image.width / image.height;

      // 计算宽高
      const [width, height] =
        imageRatio < containerRatio
          ? [
              tools.__width ?? tools.width,
              ((tools.__width ?? tools.width) / image.width) * image.height,
            ]
          : [
              ((tools.__height ?? tools.height) / image.height) * image.width,
              tools.__height ?? tools.height,
            ];

      tools.__width = width;
      tools.__height = height;
      tools.__left = (tools.__left ?? tools.left) + (tools.width - width) / 2;
      tools.__top = (tools.__top ?? tools.top) + (tools.height - height) / 2;
      tools.__angle ??= tools.angle;

      onChange?.();
    });
  }, [layer?.__uploaded_url]);
}
