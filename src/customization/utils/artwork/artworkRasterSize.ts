// 保留现有导出限制，避免预览或导出大图时占用过多内存。
export const MAX_ARTWORK_RASTER_DIMENSION = 2000;

/**
 * 默认保持原始设计尺寸（受最大长边限制）。额外倍率仅由预览弹窗传入。
 */
export function getArtworkRasterSize(width: number, height: number, rasterScale = 1) {
  const scale = Number.isFinite(rasterScale) ? Math.max(1, rasterScale) : 1;
  width *= scale;
  height *= scale;
  if (width > MAX_ARTWORK_RASTER_DIMENSION || height > MAX_ARTWORK_RASTER_DIMENSION) {
    const ratio = Math.min(
      MAX_ARTWORK_RASTER_DIMENSION / width,
      MAX_ARTWORK_RASTER_DIMENSION / height,
    );
    width *= ratio;
    height *= ratio;
  }
  // 高分辨率预览采用整数物理像素，避免浮点舍入导致少一个像素。
  if (scale > 1) {
    width = Math.min(MAX_ARTWORK_RASTER_DIMENSION, Math.round(width));
    height = Math.min(MAX_ARTWORK_RASTER_DIMENSION, Math.round(height));
  }
  return { width, height };
}

/**
 * 按预览容器实际显示宽度与设备像素比，计算需要的额外栅格分辨率。
 * 不改变原图的正常尺寸，也不改变图片的 CSS 显示宽度。
 */
export function getEffectPreviewRasterScale(
  width: number,
  height: number,
  containerWidth: number,
  devicePixelRatio: number,
) {
  if (
    !(width > 0 && height > 0 && containerWidth > 0) ||
    !Number.isFinite(devicePixelRatio) ||
    devicePixelRatio <= 1
  ) {
    return 1;
  }
  const normalSize = getArtworkRasterSize(width, height);
  const displayWidth = Math.min(containerWidth, Math.floor(normalSize.width));
  const physicalWidth = Math.ceil(displayWidth * devicePixelRatio);
  return Math.max(
    1,
    Math.min(physicalWidth / width, MAX_ARTWORK_RASTER_DIMENSION / Math.max(width, height)),
  );
}
