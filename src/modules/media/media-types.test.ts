import { describe, it, expect } from "vite-plus/test";
import { byteRange, mediaMime, mediaType } from "./media-types";
describe("上传媒体校验", () => {
  it("拒绝伪装类型、验证图片和视频文件头", () => {
    expect(mediaType("image/svg+xml", "image")).toBeUndefined();
    expect(mediaType("video/mp4", "image")).toBeUndefined();
    expect(
      mediaType("image/png", "image")?.signature(
        Uint8Array.from([137, 80, 78, 71, 13, 10, 26, 10]),
      ),
    ).toBe(true);
    expect(mediaType("image/png", "image")?.signature(Uint8Array.from([60, 115, 118, 103]))).toBe(
      false,
    );
    expect(
      mediaType("video/mp4", "video")?.signature(
        Uint8Array.from([0, 0, 0, 20, 102, 116, 121, 112]),
      ),
    ).toBe(true);
    expect(mediaMime("abc.mp4")).toBe("video/mp4");
  });
  it("正确处理媒体 seek 和无效区间", () => {
    expect(byteRange("bytes=10-20", 100)).toEqual({ start: 10, end: 20 });
    expect(byteRange("bytes=-10", 100)).toEqual({ start: 90, end: 99 });
    expect(byteRange("bytes=50-", 100)).toEqual({ start: 50, end: 99 });
    expect(byteRange("bytes=100-", 100)).toBeNull();
    expect(byteRange("bytes=2-1", 100)).toBeNull();
    expect(byteRange("bytes=0-1,2-3", 100)).toBeNull();
  });
});
