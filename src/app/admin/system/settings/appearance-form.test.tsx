// @vitest-environment jsdom
import { act, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vite-plus/test";
import AppearanceForm from "./appearance-form";
import { SETTINGS_SUCCESS_DURATION } from "./use-settings-feedback";

const mocks = vi.hoisted(() => ({ save: vi.fn() }));
vi.mock("./actions", () => ({ updateStorefrontAppearance: mocks.save }));
vi.mock("next-intl", () => ({ useLocale: () => "zh-CN" }));
vi.mock("@/i18n/admin/client", () => ({
  useAdminT: () => (key: string) => (key === "settings.saved" ? "设置已保存" : key),
}));
vi.mock("@/components/admin/antd-provider", () => ({
  default: ({ children }: { children: ReactNode }) => children,
}));
vi.mock("antd", () => ({
  Button: ({
    children,
    onClick,
    disabled,
  }: {
    children: ReactNode;
    onClick: () => void;
    disabled?: boolean;
  }) => (
    <button disabled={disabled} onClick={onClick}>
      {children}
    </button>
  ),
  Radio: { Group: () => null },
  DatePicker: { RangePicker: () => null },
  Alert: ({
    type,
    title,
    closable,
  }: {
    type: string;
    title: string;
    closable?: { onClose: () => void };
  }) => (
    <div role="alert" data-type={type}>
      <span>{title}</span>
      {closable && <button aria-label="关闭提示" onClick={closable.onClose} />}
    </div>
  ),
}));
vi.mock("@/components/ui/segmented-control", () => ({
  default: ({
    options,
    onChange,
  }: {
    options: { value: string; label: string }[];
    onChange: (event: { target: { value: string } }) => void;
  }) => (
    <div>
      {options.map((o) => (
        <button key={o.value} onClick={() => onChange({ target: { value: o.value } })}>
          {o.label}
        </button>
      ))}
    </div>
  ),
}));
it("shows the same visible success alert as the engine settings only after saving", async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  vi.useFakeTimers();
  mocks.save.mockResolvedValueOnce({
    ok: true,
    data: { mode: "on", startsAt: null, endsAt: null },
  });
  mocks.save.mockResolvedValueOnce({
    ok: true,
    data: { mode: "off", startsAt: null, endsAt: null },
  });
  mocks.save.mockResolvedValueOnce({ ok: false });
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  const click = async (label: string) =>
    act(async () => {
      [...host.querySelectorAll("button")].find((b) => b.textContent === label)!.click();
    });
  try {
    await act(async () =>
      root.render(<AppearanceForm initial={{ mode: "off", startsAt: null, endsAt: null }} />),
    );
    expect(host.querySelector('[role="alert"]')).toBeNull();
    await click("settings.now");
    await click("common.save");
    expect(host.querySelector('[role="alert"][data-type="success"]')?.textContent).toBe(
      "设置已保存",
    );
    await act(async () => vi.advanceTimersByTimeAsync(SETTINGS_SUCCESS_DURATION));
    expect(host.querySelector('[role="alert"]')).toBeNull();
    await click("settings.normal");
    await click("common.save");
    expect(host.querySelector('[role="alert"][data-type="success"]')).not.toBeNull();
    await act(async () =>
      host.querySelector<HTMLButtonElement>('button[aria-label="关闭提示"]')!.click(),
    );
    expect(host.querySelector('[role="alert"]')).toBeNull();
    await click("settings.now");
    await click("common.save");
    await act(async () => vi.advanceTimersByTimeAsync(SETTINGS_SUCCESS_DURATION * 2));
    expect(host.querySelector('[role="alert"][data-type="error"]')).not.toBeNull();
    expect(host.querySelector('[role="alert"][data-type="success"]')).toBeNull();
  } finally {
    await act(async () => root.unmount());
    host.remove();
    vi.useRealTimers();
  }
});
