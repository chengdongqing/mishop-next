/**
 * 格式化时长
 *
 * @param seconds 总秒数
 */
export function formatDuration(seconds: number) {
  // 确保输入为非负数
  const totalSeconds = Math.max(0, Math.floor(seconds));
  // 计算分钟和剩余秒数
  const minutes = Math.floor(totalSeconds / 60);
  const remainingSeconds = totalSeconds % 60;

  // 格式化为两位数
  const formattedMinutes = String(minutes).padStart(2, "0");
  const formattedSeconds = String(remainingSeconds).padStart(2, "0");

  // 返回格式化结果
  return `${formattedMinutes}:${formattedSeconds}`;
}

/**
 * 格式化数字
 *
 * @param value 数值
 * @param decimalPlaces 保留的小数位数
 */
export function formatNumber(value: number, decimalPlaces: number = 2) {
  if (isNaN(value) || isNaN(decimalPlaces) || decimalPlaces < 0) {
    throw new Error(
      "Invalid input: value must be a number and decimalPlaces must be a non-negative integer.",
    );
  }

  return Number(value.toFixed(decimalPlaces));
}
