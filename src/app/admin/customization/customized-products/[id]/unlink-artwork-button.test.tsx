// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vite-plus/test";
import UnlinkArtworkButton from "./unlink-artwork-button";

vi.mock("next-intl", () => ({ useLocale: () => "en" }));

it("asks locally and unlinks only after confirmation, with disabled permission guard", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("matchMedia", () => ({
    matches: false,
    addListener() {},
    removeListener() {},
    addEventListener() {},
    removeEventListener() {},
  }));
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  const unlink = vi.fn();
  try {
    await act(async () => root.render(<UnlinkArtworkButton disabled={false} onConfirm={unlink} />));
    const trigger = host.querySelector("button")!;
    await act(async () => trigger.click());
    expect(unlink).not.toHaveBeenCalled();
    expect(document.querySelector(".ant-modal")).toBeNull();
    const popconfirm = document.querySelector(".ant-popconfirm")!;
    expect(popconfirm.textContent).toContain("Unlink this artwork?");
    const cancel = [...popconfirm.querySelectorAll("button")].find(
      (b) => b.textContent === "Cancel",
    )!;
    await act(async () => cancel.click());
    expect(unlink).not.toHaveBeenCalled();
    await act(async () => trigger.click());
    const confirm = [
      ...document.querySelectorAll<HTMLButtonElement>(".ant-popconfirm button"),
    ].find((b) => b.textContent === "Confirm")!;
    await act(async () => confirm.click());
    expect(unlink).toHaveBeenCalledTimes(1);
    await act(async () => root.render(<UnlinkArtworkButton disabled onConfirm={unlink} />));
    expect(trigger.disabled).toBe(true);
    await act(async () => trigger.click());
    expect(unlink).toHaveBeenCalledTimes(1);
  } finally {
    await act(async () => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  }
});
