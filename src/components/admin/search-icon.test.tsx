// @vitest-environment jsdom
import { act, useRef } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vite-plus/test";
import { AdminQueryField, AdminQueryActions } from "./search-icon";
import { setVisualStyle } from "@/components/layout/visual-preview";

vi.mock("next-intl", () => ({ useLocale: () => "zh-CN" }));

it("shared GET search keeps native form data, accessible submit and reset in both appearances", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  const submitted = vi.fn();
  const reset = vi.fn();
  function Harness({ query }: { query: string }) {
    const input = useRef<HTMLInputElement>(null);
    return (
      <form
        onSubmit={(event) => {
          event.preventDefault();
          submitted(Object.fromEntries(new FormData(event.currentTarget)));
        }}
      >
        <input type="hidden" name="filter" value="published" />
        <AdminQueryField
          inputRef={input}
          query={query}
          placeholder="Product search"
          label="Search product name"
          maxLength={80}
        />
        <AdminQueryActions
          inputRef={input}
          onReset={() => reset(input.current?.value, document.activeElement === input.current)}
        />
      </form>
    );
  }
  try {
    setVisualStyle("classic");
    await act(async () => root.render(<Harness query="first" />));
    const field = host.querySelector<HTMLInputElement>('input[name="q"]')!;
    expect(field.getAttribute("aria-label")).toBe("Search product name");
    expect(field.maxLength).toBe(80);
    field.value = "typed";
    await act(async () =>
      host.querySelector<HTMLButtonElement>(".admin-search-external-submit")!.click(),
    );
    expect(submitted).toHaveBeenLastCalledWith({ q: "typed", filter: "published" });
    await act(async () => setVisualStyle("glass"));
    expect(host.querySelector(".admin-search-native-submit")).not.toBeNull();
    await act(async () =>
      host.querySelector<HTMLButtonElement>(".admin-search-native-submit")!.click(),
    );
    expect(submitted).toHaveBeenLastCalledWith({ q: "typed", filter: "published" });
    await act(async () => host.querySelector<HTMLButtonElement>('button[type="button"]')!.click());
    expect(reset).toHaveBeenCalledExactlyOnceWith("", true);
    expect(submitted).toHaveBeenCalledTimes(2);
    await act(async () => root.render(<Harness query="new URL value" />));
    expect(host.querySelector<HTMLInputElement>('input[name="q"]')?.value).toBe("new URL value");
  } finally {
    await act(async () => root.unmount());
    setVisualStyle("classic");
    host.remove();
    vi.unstubAllGlobals();
  }
});
