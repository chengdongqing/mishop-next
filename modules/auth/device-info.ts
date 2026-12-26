import { AsyncLocalStorage } from "node:async_hooks";
export type DeviceInfo = { browserFamily: string; osFamily: string };
export const deviceContext = new AsyncLocalStorage<DeviceInfo>();
/** Classify only a small allowlist of coarse device categories. Never store
 * the supplied raw header or browser/OS version in the device registry. */
export function classifyDevice(header: string | null | undefined): DeviceInfo {
  const ua = (header ?? "").slice(0, 1024);
  const osFamily =
    /iPhone|iPad|iPod/i.test(ua) || /Macintosh.*Mobile/i.test(ua)
      ? "iOS"
      : /Android/i.test(ua)
        ? "Android"
        : /Windows/i.test(ua)
          ? "Windows"
          : /CrOS/i.test(ua)
            ? "ChromeOS"
            : /Macintosh|Mac OS X/i.test(ua)
              ? "macOS"
              : /Linux/i.test(ua)
                ? "Linux"
                : "Unknown";
  const browserFamily = /Edg(?:e|A|iOS)?\//i.test(ua)
    ? "Edge"
    : /OPR\/|Opera/i.test(ua)
      ? "Opera"
      : /Firefox\/|FxiOS\//i.test(ua)
        ? "Firefox"
        : /Chrome\/|CriOS\//i.test(ua)
          ? "Chrome"
          : /Safari\//i.test(ua)
            ? "Safari"
            : "Unknown";
  return { browserFamily, osFamily };
}
export function safeDevice(input: DeviceInfo | undefined): DeviceInfo {
  const browser = ["Edge", "Opera", "Firefox", "Chrome", "Safari", "Unknown"];
  const os = ["iOS", "Android", "Windows", "ChromeOS", "macOS", "Linux", "Unknown"];
  return {
    browserFamily: input && browser.includes(input.browserFamily) ? input.browserFamily : "Unknown",
    osFamily: input && os.includes(input.osFamily) ? input.osFamily : "Unknown",
  };
}
