/**
 * glfx.js 内部使用的纹理抽象对象。
 * 实际上是 WebGL 纹理，但被库抽象。
 */
type FxTexture = object;

/**
 * 定义 glfx 实例（Canvas 元素本身）的接口。
 * 它继承了 HTMLCanvasElement 的所有属性和方法，同时添加了 glfx 特有的方法。
 */
interface FxCanvas extends HTMLCanvasElement {
  /**
   * 将 HTML/Canvas/Video 元素转换为 glfx 可以使用的纹理。
   */
  texture(
    element: HTMLImageElement | HTMLCanvasElement | OffscreenCanvas | HTMLVideoElement,
  ): FxTexture;

  /**
   * 开始一个滤镜链，用给定的纹理填充 Canvas。
   * @param texture 待处理的纹理数据。
   */
  draw(texture: FxTexture): FxCanvas;

  /**
   * 应用透视扭曲滤镜。
   * @param before 原始四边形角点坐标
   * @param after 目标四边形角点坐标
   */
  perspective(before: number[], after: number[]): FxCanvas;

  /**
   * 应用非锐化遮罩（Unsharp Mask）滤镜。常用于在 WebGL 变换后进行边缘锐化补偿。
   * @param radius 锐化半径 (通常 0.0 到 5.0)。
   * @param amount 锐化强度 (通常 0.0 到 5.0)。
   */
  unsharpMask(radius: number, amount: number): FxCanvas;

  /**
   * 应用三角模糊滤镜。常用于平滑边缘或进行通用模糊处理。
   * @param radius 模糊半径。
   */
  triangleBlur(radius: number): FxCanvas;

  /**
   * 将内部缓冲区渲染到屏幕上。
   */
  update(): FxCanvas;
}

/**
 * 声明全局的 fx 对象
 */
declare const fx: {
  /**
   * 创建一个新的 WebGL Canvas 元素，并返回 FxCanvas 实例。
   */
  canvas(): FxCanvas;
};

/**
 * 如果使用 import * as fx from 'glfx' 这样的 ES Modules 导入，需要这个模块声明
 */
declare module "glfx" {
  export = fx;
}
