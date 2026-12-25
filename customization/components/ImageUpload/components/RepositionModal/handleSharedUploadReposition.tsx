// 导入类型定义和工具函数
import { IArtworkLayer } from "@pod/types/artwork"; // 艺术品图层类型
import { Size } from "@pod/types/common"; // 通用尺寸类型
import { calculateRelativePosition } from "@pod/utils/artwork/imageLayerUtils"; // 计算相对位置的工具函数

/**
 * 处理共享图层的重新定位
 * @param layer 当前需要更新的图层
 * @param sharedLayer 共享的源图层（提供位置参考）
 * @param imageSize 图片原始尺寸
 */
export function handleSharedUploadReposition(
  layer: IArtworkLayer, // 当前处理的图层
  sharedLayer: IArtworkLayer | undefined, // 共享的源图层（可能未定义）
  imageSize: Size | null, // 图片原始尺寸（可能为null）
) {
  // 解构当前图层的工具属性
  const { tools } = layer;
  // 获取共享图层的工具属性（如果存在）
  const sharedTools = sharedLayer?.tools;

  // 检查共享图层工具和图片尺寸是否有效
  if (sharedTools && sharedTools.__width !== undefined && imageSize) {
    // 计算缩放比例（基于共享图层的宽度变化）
    const zoom = sharedTools.__width / sharedTools.width;
    // 计算当前图层的新宽度和高度（应用相同的缩放比例）
    const width = tools.width * zoom;
    const height = tools.height * zoom;

    // 声明位置偏移量变量
    let dx: number = 0;
    let dy: number = 0;

    const { x, y } = calculateRelativePosition(
      // 原始位置和尺寸
      {
        left: sharedTools.left,
        top: sharedTools.top,
        width: sharedTools.width,
        height: sharedTools.height,
      },
      // 新位置和尺寸
      {
        left: sharedTools.__left!,
        top: sharedTools.__top!,
        width: sharedTools.__width,
        height: sharedTools.__height!,
      },
      sharedTools.angle, // 旋转角度
    );

    dx = x;
    dy = y;

    // 如果共享图层有旋转角度
    if (sharedTools.__angle) {
      // 计算旋转后的相对位置

      // 获取计算出的x和y偏移量
      // dx = x;
      // dy = y;
    } else {
      // 没有旋转时，直接计算位置差
      // dx = sharedTools.__left! - sharedTools.left;
      // dy = sharedTools.__top! - sharedTools.top;
    }

    // 计算当前图层的新left位置
    const left = (dx / sharedTools.__width) * width + tools.left;
    // 计算当前图层的新top位置（考虑图片宽高比）
    const top =
      (dy / sharedTools.__height!) * (imageSize.height * (width / imageSize.width)) + tools.top;

    // console.log(sharedTools.__angle)

    // 更新当前图层的工具属性
    Object.assign(layer.tools, {
      __width: width, // 新宽度
      __height: height, // 新高度
      __left: left, // 新left位置
      __top: top, // 新top位置标
      __angle: sharedTools.__angle! - sharedTools.angle, // 新旋转角度（相对变化）
    });
  }
}
