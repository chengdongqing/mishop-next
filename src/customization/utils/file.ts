/**
 * 下载已经通过内部 RPC 获取的内容，不需要 GET 下载接口。
 */
export function downloadBlobFile(filename: string, blob: Blob) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.download = filename;
  a.href = url;
  a.click();
  // Give the browser time to start the download, including Safari.
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * 将blob类型转为file类型
 *
 * @param blob blob二进制数据
 * @param filename 文件名
 */
export function blobToFile(blob: Blob, filename: string) {
  return new File([blob], filename, {
    type: blob.type,
  });
}

/**
 * 将blob类型转为base64类型
 *
 * @param blob blob二进制数据
 */
export function blobToBase64(blob: Blob) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const res = reader.result;
      if (typeof res === "string") {
        resolve(res);
      } else {
        reject(Error("无法读取图片"));
      }
    };
    reader.onerror = () => reject(Error("无法读取图片"));
    reader.readAsDataURL(blob);
  });
}

/** For animated WebP only, use the default/first frame as the crop surface.
 * The original File is kept separately and sent to the server unchanged. */
export async function buyerImagePreview(file: File): Promise<string> {
  if (file.type !== "image/webp") return blobToBase64(file);
  const header = new Uint8Array(await file.slice(0, 21).arrayBuffer());
  const ascii = (start: number, end: number) => String.fromCharCode(...header.slice(start, end));
  const animated =
    header.length === 21 &&
    ascii(0, 4) === "RIFF" &&
    ascii(8, 12) === "WEBP" &&
    ascii(12, 16) === "VP8X" &&
    (header[20] & 2) !== 0;
  if (!animated) return blobToBase64(file);
  const bitmap = await createImageBitmap(file);
  try {
    if (bitmap.width * bitmap.height > 20_000_000) throw Error("Image dimensions exceed limit");
    const canvas = createCanvas(bitmap.width, bitmap.height);
    const ctx = canvas.getContext("2d");
    if (!ctx) throw Error("Image decoding failed");
    ctx.drawImage(bitmap, 0, 0);
    return blobToBase64(await canvasToBlob(canvas, "image/png"));
  } finally {
    bitmap.close();
  }
}

/**
 * 获取资源文件并转为base64
 *
 * @param url 资源地址
 */
export async function fetchFileAsBase64(url: string, signal?: AbortSignal) {
  const response = await fetch(url, { signal });
  if (!response.ok) throw Error("Artwork resource unavailable");
  const blob = await response.blob();
  return blobToBase64(blob);
}

// 接受的图片格式
export const AcceptedImageFormats = [
  "image/jpg",
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
  "image/heic",
  "image/heif",
].join(",");

/**
 * 创建canvas
 * 优先用离屏canvas
 *
 * @param width 宽
 * @param height 高
 */
export function createCanvas(width: number, height: number) {
  let canvas: HTMLCanvasElement | OffscreenCanvas;

  if (window.OffscreenCanvas) {
    canvas = new OffscreenCanvas(width, height);
  } else {
    canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
  }

  return canvas;
}

/**
 * canvas转为blob
 *
 * @param canvas 离屏canvas/普通canvas
 * @param type mime类型
 * @param quality 图片质量
 */
export function canvasToBlob(
  canvas: OffscreenCanvas | HTMLCanvasElement,
  type = "image/webp",
  quality = 1,
): Promise<Blob> {
  if (window.OffscreenCanvas && canvas instanceof window.OffscreenCanvas) {
    return canvas.convertToBlob({
      type,
      quality,
    });
  }

  return new Promise((resolve, reject) => {
    (canvas as HTMLCanvasElement).toBlob(
      (blob) => {
        if (blob) {
          resolve(blob);
        } else {
          reject(Error("无法导出图片"));
        }
      },
      type,
      quality,
    );
  });
}

/**
 * 解析图片信息
 *
 * @param src 图片路径
 * @returns HTMLImageElement对象
 */
export function loadImage(src: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.onload = () => {
      resolve(image);
    };
    image.onerror = () => reject(Error("无法加载图片"));
    image.crossOrigin = "anonymous";
    image.src = src;
  });
}

/**
 * 获取文件名的后缀名
 *
 * @param filename 文件名
 * @returns 后缀名（包括点）
 */
export function getFileExtension(filename: string) {
  const lastDotIndex = filename.lastIndexOf(".");
  if (lastDotIndex === -1 || lastDotIndex === 0) {
    return "";
  }

  return filename.slice(lastDotIndex);
}

export function replaceFileExtension(filename: string, newExtension: string): string {
  const extension = newExtension.replace(/^\./, "");
  if (!/^[a-zA-Z0-9]+$/.test(extension)) throw Error("Invalid new extension.");
  const oldExtension = getFileExtension(filename);
  const stem = oldExtension ? filename.slice(0, -oldExtension.length) : filename;
  return `${stem}.${extension}`;
}

async function renderFile(
  file: File,
  format: "image/png" | "image/jpeg",
  size?: { width: number; height: number },
) {
  const image = await loadImage(await blobToBase64(file));
  const { width, height } = size ?? image;
  const canvas = createCanvas(width, height);
  const ctx = canvas.getContext("2d");
  if (!ctx) throw Error("无法创建图片画布");
  ctx.drawImage(image, 0, 0, width, height);
  return canvasToBlob(canvas, format, format === "image/jpeg" ? 0.8 : 1);
}

export function file2Png(file: File): Promise<Blob> {
  return renderFile(file, "image/png");
}

export async function compressImage(file: File, width: number, height: number): Promise<File> {
  const blob = await renderFile(file, "image/jpeg", { width, height });
  return blobToFile(blob, replaceFileExtension(file.name, "jpeg"));
}

/**
 * heic格式转png
 *
 * @param file 图片文件
 */
export async function toPngIfHeic(file: File) {
  if (file.type === "image/heic" || file.type === "image/heif" || /\.hei[cf]$/i.test(file.name)) {
    try {
      const { default: decode } = await import("heic2any");
      const result = await decode({ blob: file, toType: "image/png" });
      const blob = Array.isArray(result) ? result[0] : result;
      if (!blob) throw new Error("未获得图片结果");
      return blobToFile(blob, replaceFileExtension(file.name, ".png"));
    } catch {
      throw new Error("HEIC/HEIF 转换失败，请尝试使用 PNG 或 JPEG 图片。");
    }
  }
  return file;
}
