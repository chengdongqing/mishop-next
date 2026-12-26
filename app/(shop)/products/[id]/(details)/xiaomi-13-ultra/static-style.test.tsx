import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vite-plus/test";
import Specs from "../../specs/xiaomi-13-ultra";
import Section2 from "./section2";
import Section11 from "./section11";

it("legacy static product specifications retain their original document sections", () => {
  const html = renderToStaticMarkup(<Specs />);
  for (const heading of ["外观尺寸", "内存容量", "屏幕显示", "影像系统", "包装清单"])
    expect(html).toContain(heading);
  expect(html).toContain("w-[1100px]");
  expect(html).toContain("leading-[30px]");
});
it("marketing text and feature cards retain static dimensions and content", () => {
  expect(renderToStaticMarkup(<Section2 />)).toContain("h-[340px]");
  const html = renderToStaticMarkup(<Section11 />);
  expect(html).toContain("5G 双卡双通");
  expect(html.match(/w-\[245px\]/g)).toHaveLength(3);
  expect(html).toContain("h-[262px]");
});
