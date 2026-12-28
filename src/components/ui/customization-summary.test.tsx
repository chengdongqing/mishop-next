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

it.each(["zh-CN", "zh-TW", "en", "ar"])("uses a dash for blank customization in %s", (locale) => {
  expect(
    formatCustomizationDisplay(
      [
        { label: "Name", value: "" },
        { label: "Note", value: "  " },
        { label: "Number", value: "0" },
      ],
      locale,
    ).map((entry) => entry.value),
  ).toEqual(["—", "—", "0"]);
});

it("renders included immutable fees, an upload marker without a private image request, and the correct local simulation status", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const host = document.body.appendChild(document.createElement("div")),
    root = createRoot(host);
  try {
    await act(async () =>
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
    await act(async () =>
      root.render(<CustomizationSummary display={[]} locale="en" printTestOnly />),
    );
    expect(host.textContent).toContain("Local simulation");
    expect(host.textContent).not.toContain("Print validation failed");
    expect(host.textContent).toContain("No additional options recorded");
  } finally {
    await act(async () => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  }
});

it("shows an uploaded thumbnail beside its actual field and opens a private preview", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  const id = "ab".repeat(16);
  const proto = HTMLDialogElement.prototype;
  const originalShow = proto.showModal,
    originalClose = proto.close;
  proto.showModal = function () {
    this.setAttribute("open", "");
  };
  proto.close = function () {
    this.removeAttribute("open");
  };
  try {
    await act(async () =>
      root.render(
        <CustomizationSummary
          display={[
            { label: "Name", value: "Luna" },
            { label: "Photo", value: "已上传图片" },
          ]}
          locale="en"
          photoIds={[id, "https://invalid.test/photo.png"]}
          effectPreviewUrl="/api/customization/effect-previews/cart/12"
        />,
      ),
    );
    const row = Array.from(host.querySelectorAll("dt")).find(
      (entry) => entry.textContent === "Photo",
    )?.parentElement;
    const thumbnail = new URL(row?.querySelector("img")?.getAttribute("src") ?? "", location.href);
    expect(thumbnail.origin).toBe(location.origin);
    expect(thumbnail.pathname).toBe(`/api/customization/buyer-uploads/${id}/preview`);
    expect(host.querySelectorAll("img")).toHaveLength(2);
    expect(
      new URL(
        host.querySelector('img[alt="Customized preview"]')?.getAttribute("src") ?? "",
        location.href,
      ).pathname,
    ).toBe("/api/customization/effect-previews/cart/12");
    expect(row?.querySelector("img")?.getAttribute("width")).toBe("48");
    const effect = host.querySelector('img[alt="Customized preview"]');
    expect(effect?.getAttribute("width")).toBe("104");
    expect(effect?.closest("dl")?.querySelector("dt")?.textContent).toBe("Customized preview");
    expect(effect?.closest("dd")).not.toBeNull();
    expect(effect?.closest("dl")?.className).toContain("grid-cols-[minmax(0,2fr)_minmax(0,3fr)]");
    expect(row?.className).toContain("grid-cols-[minmax(0,2fr)_minmax(0,3fr)]");
    expect(host.querySelector("[data-customization-summary]")?.className).toContain(
      "rounded-lg border",
    );
    expect(host.querySelector("[data-customization-summary]")?.className).toContain("p-3");
    expect(effect?.closest("button")?.getAttribute("aria-label")).toBeTruthy();
    await act(async () => effect?.closest("button")?.click());
    expect(document.body.querySelector("dialog[open] img")?.getAttribute("src")).toBe(
      "/api/customization/effect-previews/cart/12",
    );
    await act(async () => {
      document.body
        .querySelector<HTMLButtonElement>('dialog[open] button[aria-label="关闭预览"]')
        ?.click();
      await new Promise((resolve) => setTimeout(resolve, 510));
    });
    expect(document.body.querySelector("dialog")).toBeNull();
    await act(async () => row?.querySelector("button")?.click());
    expect(host.querySelector("dialog")).toBeNull();
    expect(document.body.querySelector("dialog[open] img")?.getAttribute("src")).toBe(
      `/api/customization/buyer-uploads/${id}/preview`,
    );
    expect(host.textContent).not.toContain(id);
  } finally {
    await act(async () => root.unmount());
    host.remove();
    proto.showModal = originalShow;
    proto.close = originalClose;
    vi.unstubAllGlobals();
  }
});
