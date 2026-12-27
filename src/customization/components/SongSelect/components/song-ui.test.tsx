// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vite-plus/test";
import type { IArtworkSong } from "@pod/types/artwork";
import { MusicPlayer } from "./MusicPlayer/MusicPlayer";
import { SongSearchModal } from "./SongSearchModal/SongSearchModal";

const fixture: IArtworkSong = {
  id: "manual:fixture",
  uri: "manual:fixture",
  source: "manual",
  name: "Local fixture title",
  artists: "Fixture artist",
  album_name: "Fixture album",
  duration_ms: null,
};
const mock = vi.hoisted(() => ({
  popular: vi.fn(),
  search: vi.fn(),
}));
vi.mock("@pod/services/artwork", () => ({
  fetchPopularSongs: mock.popular,
  searchSongs: mock.search,
}));
vi.mock("@pod/contexts/front/FormContext", () => ({
  useFormContext: () => ({ direction: "rtl" }),
}));
vi.mock("@pod/hooks/useMobile", () => ({ useIsMobile: () => false }));
vi.mock("./PlayButton/PlayButton", () => ({
  PlayButton: () => {
    throw new Error("Synthetic metadata must never create a media player");
  },
}));

it("local metadata card, selection and manual fields render without any audio or external requests", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("matchMedia", () => ({
    matches: false,
    addListener() {},
    removeListener() {},
    addEventListener() {},
    removeEventListener() {},
  }));
  const network = vi.fn(() => Promise.reject(Error("Network disabled in metadata UI fixture")));
  vi.stubGlobal("fetch", network);
  mock.popular.mockResolvedValue({
    data: { list: [fixture], catalog: { mode: "local", count: 1 } },
  });
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  const remove = vi.fn();
  const select = vi.fn();
  const close = vi.fn();
  try {
    await act(async () => root.render(<MusicPlayer song={fixture} onRemove={remove} />));
    expect(host.textContent).toContain("Fixture album");
    expect(host.querySelector("audio")).toBeNull();
    await act(async () =>
      host.querySelector<HTMLButtonElement>('button[aria-label="Remove selected song"]')!.click(),
    );
    expect(remove).toHaveBeenCalledTimes(1);
    await act(async () => root.render(<SongSearchModal open onChange={select} onClose={close} />));
    const dialog = document.body.querySelector<HTMLElement>('[role="dialog"]')!;
    expect(dialog).not.toBeNull();
    expect(dialog.textContent).toContain("Local fixture title");
    const result = [...dialog.querySelectorAll("button")].find((button) =>
      button.textContent?.includes("Local fixture title"),
    )!;
    await act(async () => result.click());
    expect(select).toHaveBeenCalledWith(fixture);
    const manual = [...dialog.querySelectorAll("button")].find((button) =>
      button.textContent?.includes("Enter song manually"),
    )!;
    await act(async () => manual.click());
    expect(dialog.querySelector('input[aria-label="Manual song name"]')).not.toBeNull();
    expect(dialog.querySelector('input[aria-label="Manual artist"]')).not.toBeNull();
    const manualInput = dialog.querySelector<HTMLInputElement>(
      'input[aria-label="Manual artist"]',
    )!;
    manualInput.focus();
    await act(async () => {
      manualInput.dispatchEvent(
        new KeyboardEvent("keydown", {
          key: "Escape",
          keyCode: 27,
          bubbles: true,
          cancelable: true,
        }),
      );
    });
    expect(close).toHaveBeenCalledTimes(1);
    expect(network).not.toHaveBeenCalled();
    expect(mock.search).not.toHaveBeenCalled();
    expect(document.body.querySelector("audio")).toBeNull();
  } finally {
    await act(async () => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  }
});
