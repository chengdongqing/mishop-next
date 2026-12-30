// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vite-plus/test";
import ProductReviewForm from "./product-review-form";

const mock = vi.hoisted(() => ({ create: vi.fn(async () => ({ ok: true, data: undefined })) }));
vi.mock("@/services/product-reviews", () => ({ createProductReview: mock.create }));
vi.mock("next-intl", () => ({ useLocale: () => "en" }));
vi.mock("@/components/ui/toast", () => ({ default: { warning: vi.fn() } }));

it("selects, previews and removes files; submits only the remaining image with its product review", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const previousCreate = URL.createObjectURL,
    previousRevoke = URL.revokeObjectURL;
  let counter = 0;
  URL.createObjectURL = vi.fn(() => `blob:review-${++counter}`);
  URL.revokeObjectURL = vi.fn();
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  try {
    await act(async () =>
      root.render(
        <ProductReviewForm orderId={5} item={{ id: 7, name: "Mug", pictureUrl: "/mug.png" }} />,
      ),
    );
    expect(host.textContent).not.toContain("Review photos");
    expect(host.textContent).not.toContain("Up to 10 photos");
    expect(
      host.querySelector('button[aria-label="Add photo"]')?.getAttribute("aria-description"),
    ).toContain("PNG, JPEG or WebP");
    expect(host.querySelector('[role="group"][aria-label="Review photos"]')).not.toBeNull();
    const input = host.querySelector<HTMLInputElement>('input[type="file"]')!;
    const photos = [
      new File(["one"], "first.png", { type: "image/png" }),
      new File(["two"], "second.webp", { type: "image/webp" }),
    ];
    Object.defineProperty(input, "files", { value: photos, configurable: true });
    await act(async () => input.dispatchEvent(new Event("change", { bubbles: true })));
    expect(host.querySelectorAll('img[src^="blob:"]')).toHaveLength(2);
    await act(async () =>
      host.querySelector<HTMLButtonElement>('button[aria-label="Remove photo 1"]')!.click(),
    );
    expect(host.querySelectorAll('img[src^="blob:"]')).toHaveLength(1);
    expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:review-1");
    await act(async () => host.querySelector("form")!.requestSubmit());
    expect(mock.create).toHaveBeenCalledTimes(1);
    const call = mock.create.mock.calls[0] as unknown[];
    expect(call.slice(0, 2)).toEqual([5, 7]);
    const submitted = (call[3] as FormData).getAll("photo") as File[];
    expect(submitted.map((file) => file.name)).toEqual(["second.webp"]);
  } finally {
    await act(async () => root.unmount());
    host.remove();
    URL.createObjectURL = previousCreate;
    URL.revokeObjectURL = previousRevoke;
    vi.unstubAllGlobals();
  }
});
