import { IArtworkLayer } from "@pod/types/artwork";
import { loadImage } from "@pod/utils/file";
import { useEffect, useEffectEvent, useState } from "react";

export function useSetupDimensions(
  layer: IArtworkLayer | undefined,
  enabled = true,
  onChange?: (image: HTMLImageElement) => void,
) {
  const changed = useEffectEvent((image: HTMLImageElement) => onChange?.(image));
  const url = layer?.__uploaded_url;
  useEffect(() => {
    if (!layer || !url || layer.tools.__width !== undefined || !enabled) {
      return;
    }

    let active = true;
    void loadImage(url)
      .then((image) => {
        const { tools } = layer;
        if (
          !active ||
          layer.__uploaded_url !== url ||
          tools.__width !== undefined ||
          image.width <= 0 ||
          image.height <= 0 ||
          tools.width <= 0 ||
          tools.height <= 0
        ) {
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

        changed(image);
      })
      .catch(() => {
        if (active && layer.__uploaded_url === url) console.warn("无法初始化图片位置");
      });
    return () => {
      active = false;
    };
  }, [layer, url, enabled]);
}

/** Report only the image for the current source, even when earlier requests finish late. */
export function useLoadedImage(url?: string) {
  const [result, setResult] = useState<{ url: string; image: HTMLImageElement | null }>();
  useEffect(() => {
    if (!url) return;
    let active = true;
    void loadImage(url).then(
      (image) => {
        if (active) setResult({ url, image });
      },
      () => {
        if (active) setResult({ url, image: null });
      },
    );
    return () => {
      active = false;
    };
  }, [url]);
  return result?.url === url ? (result?.image ?? null) : null;
}
