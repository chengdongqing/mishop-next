// @vitest-environment jsdom
import { act, useEffect } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vite-plus/test";
import { createShopT } from "@/i18n/shop/messages";
import type { CanvasCropSelection } from "crop-lattice";
import CropPanel from "./crop-panel";

const drawImage = vi.hoisted(() => vi.fn());
vi.mock("crop-lattice", () => ({
  default: function MockCropLattice({
    src,
    disabled,
    onChange,
  }: {
    src: string | null;
    disabled: boolean;
    onChange: (value: CanvasCropSelection) => void;
  }) {
    useEffect(() => {
      if (!src) return;
      const image = new Image();
      image.src = src;
      onChange({ image, rect: { x: 17, y: 25, width: 120, height: 120 } });
    }, [src, onChange]);
    return <div data-crop-editor data-disabled={disabled} />;
  },
}));
vi.mock("@/components/ui/toast", () => ({ default: { warning: vi.fn() } }));

it("keeps the crop and reports failure in place, locks duplicates and retries the same selection", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const create = vi.fn(() => "blob:avatar");
  const revoke = vi.fn();
  const originalCreate = URL.createObjectURL,
    originalRevoke = URL.revokeObjectURL;
  URL.createObjectURL = create;
  URL.revokeObjectURL = revoke;
  vi.stubGlobal(
    "OffscreenCanvas",
    class {
      getContext() {
        return { drawImage };
      }
      async convertToBlob() {
        return new Blob(["cropped"], { type: "image/webp" });
      }
    },
  );
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  const pending = vi.fn(),
    reset = vi.fn();
  let finish: (error: string | undefined) => void = () => {};
  const upload = vi.fn(
    () =>
      new Promise<string | undefined>((resolve) => {
        finish = resolve;
      }),
  );
  const file = new File(["original"], "portrait.png", { type: "image/png" });
  try {
    await act(async () =>
      root.render(
        <CropPanel
          file={file}
          onChange={upload}
          onReset={reset}
          onPendingChange={pending}
          t={createShopT("en")}
        />,
      ),
    );
    const [again, confirm] = Array.from(
      host.querySelectorAll<HTMLButtonElement>("[data-avatar-crop-action]"),
    );
    expect(confirm.disabled).toBe(false);
    await act(async () => {
      confirm.click();
      confirm.click();
    });
    expect(upload).toHaveBeenCalledTimes(1);
    expect(confirm.disabled).toBe(true);
    expect(again.disabled).toBe(true);
    expect(host.querySelector("[data-crop-editor]")?.getAttribute("data-disabled")).toBe("true");
    expect(pending).toHaveBeenLastCalledWith(true);
    await act(async () => finish("Could not upload the avatar. Try again."));
    expect(host.querySelector('[role="alert"]')?.textContent).toContain("Try again");
    expect(confirm.disabled).toBe(false);
    expect(pending).toHaveBeenLastCalledWith(false);
    expect(create).toHaveBeenCalledTimes(1);
    expect(reset).not.toHaveBeenCalled();
    await act(async () => confirm.click());
    expect(upload).toHaveBeenCalledTimes(2);
    expect(drawImage.mock.calls.map((args) => args.slice(1))).toEqual([
      [17, 25, 120, 120, 0, 0, 360, 360],
      [17, 25, 120, 120, 0, 0, 360, 360],
    ]);
    await act(async () => finish(undefined));
    expect(host.querySelector('[role="alert"]')).toBeNull();
    expect(pending).toHaveBeenLastCalledWith(false);
  } finally {
    await act(async () => root.unmount());
    host.remove();
    URL.createObjectURL = originalCreate;
    URL.revokeObjectURL = originalRevoke;
    vi.unstubAllGlobals();
  }
});
