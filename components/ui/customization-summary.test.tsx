// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vite-plus/test";
import CustomizationSummary, { formatCustomizationDisplay } from "./customization-summary";

const display = [
  { label: "Name", value: "  Luna  " },
  { label: "Date", value: "2020" },
  { label: "Name · 字体", value: "Cookie" },
  { label: "Name · 颜色", value: "#33bb77" },
  { label: "Pet", value: "已选择素材" },
  { label: "Photo", value: "已上传图片" },
  { label: "Legacy resource", value: "/api/customization/media/private-key" },
  { label: "Legacy upload", value: "a".repeat(32) },
  { label: "Legacy external", value: "https://example.test/private.jpg" },
];

it("preserves exact typed values and merchant labels, localizes known fields, never shows resource identifiers", () => {
  const entries = formatCustomizationDisplay(display, "en");
  expect(entries[0].value).toBe("  Luna  ");
  expect(entries[1].value).toBe("2020");
  expect(entries[2]).toMatchObject({ label: "Name · Font", value: "Cookie" });
  expect(entries[3]).toMatchObject({ label: "Name · Color", value: "#33bb77", color: "#33bb77" });
  expect(entries[4].value).toContain("selected");
  expect(entries[5].value).toBe("Image uploaded");
  expect(entries.slice(6).map((e) => e.value)).toEqual([
    "Selection recorded",
    "Selection recorded",
    "Selection recorded",
  ]);
});

it("renders included immutable fees, an upload marker without a private image request, and the correct local simulation status", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const host = document.body.appendChild(document.createElement("div")),
    root = createRoot(host);
  try {
    await act(() =>
      root.render(
        <CustomizationSummary
          display={display}
          feePerUnit="2.50"
          quantity={3}
          locale="en"
          printTestOnly
          printTestReason="print_resolution"
        />,
      ),
    );
    expect(host.textContent).toContain("Customization details");
    expect(host.textContent).toContain("Customization fee (included)");
    expect(host.textContent).toContain("¥7.5");
    expect(host.textContent).toContain("¥2.5 × 3");
    expect(host.textContent).toContain("Print validation failed");
    expect(host.textContent).toContain("resolution is too low");
    expect(host.textContent).not.toContain("private-key");
    expect(host.textContent).not.toContain("a".repeat(32));
    expect(host.textContent).not.toContain("https://");
    expect(host.querySelectorAll("img,a")).toHaveLength(0);
    await act(() => root.render(<CustomizationSummary display={[]} locale="en" printTestOnly />));
    expect(host.textContent).toContain("Local simulation");
    expect(host.textContent).not.toContain("Print validation failed");
    expect(host.textContent).toContain("No additional options recorded");
  } finally {
    await act(() => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  }
});
