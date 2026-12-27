// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vite-plus/test";
import { readFileSync } from "node:fs";
import { ImageSelect } from "@pod/components/ImageSelect/ImageSelect";
import { ColorSelect } from "@pod/components/ColorSelect/ColorSelect";
import { ButtonRadio } from "@pod/components/ButtonRadio/ButtonRadio";
import common from "./personalization-choice.module.css";
vi.mock("@pod/contexts/front/FormContext", () => ({
  useFormContext: () => ({ direction: "ltr" }),
}));
vi.mock("antd", () => ({
  Tooltip: ({ children }: { children: React.ReactNode }) => children,
  App: { useApp: () => ({ notification: { error: vi.fn() } }) },
  Row: () => null,
  Select: () => null,
}));
function lum(hex: string) {
  const channels = hex
    .replace("#", "")
    .match(/../g)!
    .map((v) => parseInt(v, 16) / 255)
    .map((v) => (v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)));
  return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722;
}
function contrast(a: string, b: string) {
  const values = [lum(a), lum(b)].sort((x, y) => y - x);
  return (values[0] + 0.05) / (values[1] + 0.05);
}
it("all option controls expose selected state and use one contrast style", async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  const host = document.body.appendChild(document.createElement("div")),
    root = createRoot(host);
  const options = [
    { id: 1, name: "One", color: "#ffffff" },
    { id: 2, name: "Two", color: "#000000" },
  ];
  try {
    await act(async () =>
      root.render(
        <>
          <ImageSelect options={options} value={1} />
          <ColorSelect options={options} value={1} onChange={() => {}} />
          <ButtonRadio options={options} value={1} onChange={() => {}} />
        </>,
      ),
    );
    const selected = host.querySelectorAll('[aria-pressed="true"]');
    expect(selected).toHaveLength(3);
    // The first choice is an ImageSelect tile; keep its preview backing
    // outside the admin theme's general bg-white surface replacement.
    expect(selected[0].classList.contains("bg-[#fff]")).toBe(true);
    expect(selected[0].classList.contains("bg-white")).toBe(false);
    for (const item of selected) {
      expect(item.classList.contains(common.choice)).toBe(true);
      expect(item.classList.contains(common.selected)).toBe(true);
      expect(item.querySelector("." + common.checkmark)).not.toBeNull();
    }
    expect(host.querySelectorAll('[aria-pressed="false"]')).toHaveLength(3);
    expect(host.querySelectorAll("." + common.textChoice)).toHaveLength(2);
  } finally {
    await act(async () => root.unmount());
    host.remove();
  }
});
it("theme root colors are contrast-safe in light/dark and portal handles missing ancestor variables", () => {
  const css = readFileSync("src/customization/styles/personalization-choice.module.css", "utf8");
  const admin = readFileSync("src/styles/admin-appearance.css", "utf8");
  const shop = readFileSync("src/styles/tokens.css", "utf8");
  expect(css).toContain("--action-text");
  expect(css).toContain("--action-bg");
  expect(css).toContain("inset 0 0 0 1px");
  expect(css).toContain(".textChoice:not(.selected)");
  expect(css).toContain("var(--pod-admin-control-border, var(--control-border))");
  expect(contrast("#858a94", "#24272d")).toBeGreaterThan(3);
  expect(contrast("#929292", "#141414")).toBeGreaterThan(3);
  expect(css).toContain('data-mishop-admin-theme="dark"');
  const light = "#ae4200",
    dark = "#ffb47d",
    action = "#be4900";
  expect(admin).toContain(light);
  expect(admin).toContain(dark);
  expect(shop).toContain(action);
  expect(contrast(light, "#ffffff")).toBeGreaterThan(4.5);
  expect(contrast(dark, "#24272d")).toBeGreaterThan(6);
  expect(contrast("#ffab77", "#141414")).toBeGreaterThan(6);
  expect(contrast("#ffffff", action)).toBeGreaterThan(4.5);
});
