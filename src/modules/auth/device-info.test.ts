import { expect, it } from "vite-plus/test";
import { classifyDevice, safeDevice } from "./device-info";
it("extracts only coarse browser/OS labels, never raw header, version or secrets", () => {
  expect(
    classifyDevice(
      "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/120.0 Safari/537.36",
    ),
  ).toEqual({ browserFamily: "Chrome", osFamily: "macOS" });
  expect(
    classifyDevice(
      "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0) Version/18.0 Mobile/15E148 Safari/604.1",
    ),
  ).toEqual({ browserFamily: "Safari", osFamily: "iOS" });
  expect(classifyDevice("Mozilla Windows Chrome/1 Edg/2")).toEqual({
    browserFamily: "Edge",
    osFamily: "Windows",
  });
  expect(safeDevice({ browserFamily: "password:secret", osFamily: "192.0.2.1" })).toEqual({
    browserFamily: "Unknown",
    osFamily: "Unknown",
  });
});
