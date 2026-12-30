import { expect, it } from "vite-plus/test";
import {
  allowedDynamicMedia,
  allowedDynamicCss,
  allowedDynamicSnapshotMedia,
  XIAOMI_MEDIA_PREFIX,
  XIAOMI_SPECS_MEDIA_PREFIX,
} from "./media-policy";
it("only allows data images and exact authorized HTTPS product-directory media", () => {
  expect(
    allowedDynamicMedia(XIAOMI_MEDIA_PREFIX + "14554.png?x-fds-process=image/resize,q_90", "image"),
  ).toBe(true);
  expect(allowedDynamicMedia(XIAOMI_MEDIA_PREFIX + "video_show.mp4", "video")).toBe(true);
  expect(allowedDynamicMedia(XIAOMI_SPECS_MEDIA_PREFIX + "3935.png", "image")).toBe(true);
  expect(allowedDynamicMedia(XIAOMI_SPECS_MEDIA_PREFIX + "video.mp4", "video")).toBe(false);
  expect(allowedDynamicMedia(XIAOMI_MEDIA_PREFIX + "video_show.mp4", "image")).toBe(false);
  expect(allowedDynamicMedia("data:image/svg+xml,%3Csvg%3E", "image")).toBe(true);
  expect(allowedDynamicMedia("https://cdn.cnbj1.fds.api.mi-img.com/elsewhere/h.jpg", "image")).toBe(
    false,
  );
  expect(
    allowedDynamicMedia(
      "https://cdn.cnbj1.fds.api.mi-img.com.evil.invalid/product-images/xiaomi-13-Ulimited-edition1byfh9/h.jpg",
      "image",
    ),
  ).toBe(false);
  expect(allowedDynamicMedia(XIAOMI_MEDIA_PREFIX + "../different/h.jpg", "image")).toBe(false);
  expect(
    allowedDynamicMedia(
      "https://user:secret@cdn.cnbj1.fds.api.mi-img.com/product-images/xiaomi-13-Ulimited-edition1byfh9/h.jpg",
      "image",
    ),
  ).toBe(false);
  expect(
    allowedDynamicMedia(XIAOMI_MEDIA_PREFIX.replace("https:", "http:") + "h.jpg", "image"),
  ).toBe(false);
});
it("validates literal CSS URLs and HTML image/video attrs, rejects unauthorized resources", () => {
  expect(
    allowedDynamicCss(
      `p{background:url("${XIAOMI_MEDIA_PREFIX}14554.png?x-fds-process=image/resize,q_90")}`,
    ),
  ).toBe(true);
  expect(allowedDynamicCss("p{background:url(https://unrelated.invalid/h.jpg)}")).toBe(false);
  expect(
    allowedDynamicSnapshotMedia(
      `<img src="${XIAOMI_MEDIA_PREFIX}3.jpg?x=1&amp;y=2"><video src="${XIAOMI_MEDIA_PREFIX}video_show.mp4"></video>`,
    ),
  ).toBe(true);
  expect(allowedDynamicSnapshotMedia('<img src="https://unrelated.invalid/h.jpg">')).toBe(false);
  expect(allowedDynamicSnapshotMedia(`<a href="${XIAOMI_MEDIA_PREFIX}3.jpg">link</a>`)).toBe(false);
  expect(
    allowedDynamicSnapshotMedia(`<audio src="${XIAOMI_MEDIA_PREFIX}video_show.mp4"></audio>`),
  ).toBe(false);
});
