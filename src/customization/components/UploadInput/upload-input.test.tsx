// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vite-plus/test";
import { UploadInput } from "./UploadInput";
vi.mock("@/i18n/admin/client", () => ({ useAdminT: () => (key: string) => key }));
vi.mock("@pod/services/common", () => ({ uploadFile: vi.fn() }));
it("the shared upload input retains the existing remove callback and asset value", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const host = document.body.appendChild(document.createElement("div")),
    root = createRoot(host),
    change = vi.fn();
  try {
    await act(async () =>
      root.render(<UploadInput value="/existing-image.png" onChange={change} />),
    );
    expect(host.querySelector("input")?.value).toBe("/existing-image.png");
    const remove = host.querySelector<HTMLElement>('[role="button"][class*="absolute!"]')!;
    await act(async () => remove.click());
    expect(change).toHaveBeenCalledExactlyOnceWith(undefined);
  } finally {
    await act(async () => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  }
});
