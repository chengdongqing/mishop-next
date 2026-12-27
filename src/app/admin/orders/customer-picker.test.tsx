// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vite-plus/test";
import CustomerPicker from "./customer-picker";
import { findCustomerOptions } from "./actions";

vi.mock("./actions", () => ({ findCustomerOptions: vi.fn() }));
vi.mock("next-intl", () => ({ useLocale: () => "en" }));
vi.mock("@/modules/admin/appearance/store", () => ({ useResolvedAdminAppearance: () => "light" }));

it("uses remote search without selecting stale data, and a real AntD option returns the customer", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("matchMedia", () => ({
    matches: false,
    addListener() {},
    removeListener() {},
    addEventListener() {},
    removeEventListener() {},
  }));
  vi.useFakeTimers();
  const first = { id: 1, name: "First", phone: "123****001" };
  const second = { id: 2, name: "Second", phone: "123****002" };
  let resolveFirst: (data: [typeof first]) => void = () => {};
  vi.mocked(findCustomerOptions)
    .mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveFirst = resolve;
        }),
    )
    .mockResolvedValueOnce([second]);
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  const select = vi.fn();
  try {
    await act(async () => root.render(<CustomerPicker onSelect={select} />));
    expect(host.querySelector(".ant-select-selection-placeholder")?.textContent).toBe(
      "Search customers",
    );
    const input = host.querySelector<HTMLInputElement>('[role="combobox"]')!;
    await act(async () =>
      host
        .querySelector(".ant-select-selector")!
        .dispatchEvent(new MouseEvent("mousedown", { bubbles: true })),
    );
    const enter = async (text: string) =>
      act(async () => {
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(
          input,
          text,
        );
        input.dispatchEvent(new Event("input", { bubbles: true }));
        await vi.advanceTimersByTimeAsync(300);
      });
    await enter("First");
    await enter("Second");
    await act(async () => resolveFirst([first]));
    const options = [...document.querySelectorAll<HTMLElement>(".ant-select-item-option")];
    expect(options).toHaveLength(1);
    expect(options[0].textContent).toContain("Second");
    expect(options[0].textContent).not.toContain("First");
    await act(async () => options[0].click());
    expect(select).toHaveBeenCalledExactlyOnceWith(second);
  } finally {
    await act(async () => root.unmount());
    host.remove();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  }
});
