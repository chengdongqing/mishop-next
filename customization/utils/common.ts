/**
 * 查询最大值
 *
 * @param options 数据项
 * @param key 用于比较的key
 */
export function findMaxValue<T>(options: T[], key: keyof T): number {
  if (!options.length) {
    return 0;
  }

  let maxValue = options[0][key] as number;

  for (let i = 1; i < options.length; i++) {
    const value = options[i][key] as number;
    if (value > maxValue) {
      maxValue = value;
    }
  }

  return maxValue;
}

/**
 * 生成id
 *
 * @returns 长度为6的随机数
 */
export function generateId(): number {
  const randomNum = Math.floor(Math.random() * 1000); // 生成0-999的随机数
  const timestamp = Date.now() % 1000; // 获取时间戳的最后3位
  return parseInt((randomNum * 1000 + timestamp).toString().padStart(6, "0")); // 合并随机数
}

// 是否是本地
export const isDebugMode = process.env.NEXT_PUBLIC_DEBUG_MODE === "true";

// 是否是iOS平台
export const is_iOS = /iPad|iPhone|iPod/.test(navigator.userAgent);

// 是否是苹果设备
export const isAppleDevice = /Mac|iPad|iPhone|iPod/.test(navigator.userAgent);

// 是否是Safari浏览器或是iOS端
export const isSafariOrIOS = /^((?!chrome|android).)*safari/i.test(navigator.userAgent) || is_iOS;

// 不同操作系统的操作键
export const ACTION_KEY = isAppleDevice ? "⌘" : "Ctrl";

// 空白图片
export const EMPTY_IMAGE =
  "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7";

/**
 * 等待指定时长
 */
export async function sleep(ms = 2000) {
  await new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * 从字符串提取数字
 */
export function extractNumber(priceStr: string) {
  const match = priceStr.match(/\d+(\.\d+)?/);
  return match ? parseFloat(match[0]) : null;
}
