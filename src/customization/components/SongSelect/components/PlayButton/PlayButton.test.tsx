// @vitest-environment jsdom
import { act, useState } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vite-plus/test";
import { PlayButton } from "./PlayButton";

it("uses native playback lifecycle, ignores stale failure, and stops on selection change", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  const pending: { reject: (reason: Error) => void; resolve: () => void }[] = [];
  const playing = new WeakSet<HTMLMediaElement>();
  vi.spyOn(HTMLMediaElement.prototype, "paused", "get").mockImplementation(function (
    this: HTMLMediaElement,
  ) {
    return !playing.has(this);
  });
  vi.spyOn(HTMLMediaElement.prototype, "play").mockImplementation(function (
    this: HTMLMediaElement,
  ) {
    playing.add(this);
    return new Promise<void>((resolve, reject) => pending.push({ resolve, reject }));
  });
  const pause = vi.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(function (
    this: HTMLMediaElement,
  ) {
    playing.delete(this);
  });
  const fetch = vi.fn();
  vi.stubGlobal("fetch", fetch);
  const paths = ["/pod-music/fixture-a.wav", "/pod-music/fixture-b.wav"];
  function Picker() {
    const [active, setActive] = useState<string>();
    return (
      <>
        {paths.map((src) => (
          <PlayButton
            key={src}
            src={src}
            isPlaying={active === src}
            onPlayingChange={(value) =>
              setActive((current) => (value ? src : current === src ? undefined : current))
            }
          />
        ))}
      </>
    );
  }
  try {
    await act(async () => root.render(<Picker />));
    const [first, second] = [...host.querySelectorAll("button")];
    const [audioA, audioB] = [...host.querySelectorAll("audio")];
    expect(audioA.preload).toBe("none");
    await act(async () => first.click());
    expect(first.getAttribute("aria-label")).toBe("Stop preview");
    await act(async () => second.click());
    expect(pause).toHaveBeenCalledTimes(1);
    expect(audioA.paused).toBe(true);
    await act(async () => pending[0].reject(Error("old failure")));
    expect(second.getAttribute("aria-label")).toBe("Stop preview");
    await act(async () => pending[1].resolve());
    await act(async () => audioB.dispatchEvent(new Event("ended")));
    expect(second.getAttribute("aria-label")).toBe("Play preview");
    await act(async () => first.click());
    await act(async () => pending[2].reject(Error("blocked play")));
    expect(first.getAttribute("aria-label")).toBe("Preview unavailable; retry");
    await act(async () => first.click());
    await act(async () => pending[3].resolve());
    await act(async () =>
      root.render(
        <PlayButton
          src="https://external.invalid/fixture.wav"
          isPlaying={false}
          onPlayingChange={() => {}}
        />,
      ),
    );
    expect(host.querySelector("audio")).toBeNull();
    expect(audioA.paused).toBe(true);
    expect(fetch).not.toHaveBeenCalled();
  } finally {
    await act(async () => root.unmount());
    host.remove();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  }
});
