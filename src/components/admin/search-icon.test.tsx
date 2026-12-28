// @vitest-environment jsdom
import { act, useRef } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vite-plus/test";
import { AdminQueryField } from "./search-icon";

vi.mock("next-intl", () => ({ useLocale: () => "zh-CN" }));

it("shared GET search keeps native form data, accessible submit and inline clearing", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  const submitted = vi.fn();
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
      </form>
    );
  }
  try {
    await act(async () => root.render(<Harness query="first" />));
    const field = host.querySelector<HTMLInputElement>('input[name="q"]')!;
    expect(field.getAttribute("aria-label")).toBe("Search product name");
    expect(field.maxLength).toBe(80);
    // AntD allowClear renders an affix wrapper inside the label. Keep this
    // exact DOM structure covered by the shared capsule's inner reset.
    expect(
      host.querySelector(".admin-search-native-form > label > .ant-input-affix-wrapper > input"),
    ).toBe(field);
    field.value = "typed";
    await act(async () =>
      host.querySelector<HTMLButtonElement>(".admin-search-native-submit")!.click(),
    );
    expect(submitted).toHaveBeenLastCalledWith({ q: "typed", filter: "published" });
    expect(host.textContent).not.toContain("重置");
    await act(async () => host.querySelector<HTMLElement>(".ant-input-clear-icon")!.click());
    expect(field.value).toBe("");
    expect(submitted).toHaveBeenCalledTimes(2);
    expect(submitted).toHaveBeenLastCalledWith({ q: "", filter: "published" });
    await act(async () => root.render(<Harness query="new URL value" />));
    expect(host.querySelector<HTMLInputElement>('input[name="q"]')?.value).toBe("new URL value");
  } finally {
    await act(async () => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  }
});
