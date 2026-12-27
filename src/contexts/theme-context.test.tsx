// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vite-plus/test";
import { ThemeProvider, useThemePreference } from "./theme-context";
import type { Theme } from "@/types/common";

const save = vi.hoisted(() => vi.fn());
vi.mock("@/services/theme", () => ({ setUserTheme: save }));

function PreferenceControl() {
  const { theme, setTheme, pending } = useThemePreference();
  return (
    <>
      <output>{theme}</output>
      <button disabled={pending} onClick={() => setTheme("dark")}>
        Dark
      </button>
    </>
  );
}

it("immediately persists the canonical cookie and survives a reload before the action completes", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("matchMedia", () => ({
    matches: false,
    addEventListener() {},
    removeEventListener() {},
  }));
  document.cookie = "theme=light; Path=/";
  let complete = () => {};
  save.mockImplementation(
    () =>
      new Promise<void>((resolve) => {
        complete = resolve;
      }),
  );
  const host = document.body.appendChild(document.createElement("div"));
  let root = createRoot(host);
  try {
    await act(async () =>
      root.render(
        <ThemeProvider theme="light">
          <PreferenceControl />
        </ThemeProvider>,
      ),
    );
    await act(async () => host.querySelector("button")!.click());
    expect(document.documentElement.classList.contains("dark")).toBe(true);
    expect(document.cookie).toContain("theme=dark");
    expect(host.querySelector("button")!.disabled).toBe(true);
    expect(save).toHaveBeenCalledWith("dark");
    // Emulate the server's new request reading the cookie while prior action is still pending.
    const serverTheme = document.cookie.match(/(?:^|; )theme=(light|dark|system)/)?.[1] as Theme;
    await act(async () => root.unmount());
    root = createRoot(host);
    await act(async () =>
      root.render(
        <ThemeProvider theme={serverTheme}>
          <PreferenceControl />
        </ThemeProvider>,
      ),
    );
    expect(host.querySelector("output")!.textContent).toBe("dark");
    expect(document.documentElement.classList.contains("dark")).toBe(true);
    await act(async () => complete());
  } finally {
    await act(async () => root.unmount());
    host.remove();
    document.cookie = "theme=; Path=/; Max-Age=0";
    document.documentElement.classList.remove("dark");
    vi.unstubAllGlobals();
    save.mockReset();
  }
});

it("rolls back both the UI and shared cookie if validated server persistence fails", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("matchMedia", () => ({
    matches: false,
    addEventListener() {},
    removeEventListener() {},
  }));
  document.cookie = "theme=light; Path=/";
  let fail = () => {};
  save.mockImplementation(
    () =>
      new Promise<void>((_, reject) => {
        fail = () => reject(Error("offline"));
      }),
  );
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  try {
    await act(async () =>
      root.render(
        <ThemeProvider theme="light">
          <PreferenceControl />
        </ThemeProvider>,
      ),
    );
    await act(async () => host.querySelector("button")!.click());
    expect(document.cookie).toContain("theme=dark");
    await act(async () => fail());
    expect(document.cookie).toContain("theme=light");
    expect(document.documentElement.classList.contains("dark")).toBe(false);
    expect(host.querySelector("button")!.disabled).toBe(false);
  } finally {
    await act(async () => root.unmount());
    host.remove();
    document.cookie = "theme=; Path=/; Max-Age=0";
    vi.unstubAllGlobals();
    save.mockReset();
  }
});
