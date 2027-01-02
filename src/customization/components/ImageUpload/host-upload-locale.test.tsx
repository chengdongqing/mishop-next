// @vitest-environment jsdom
import { act, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vite-plus/test";
import { createShopT } from "@/i18n/shop/messages";
import { buyerUploadLabels } from "@pod/features/native-product-preview/NativeBuyerUploadContext";
import type { IArtworkLayer } from "@pod/types/artwork";
import HostImageUpload from "./HostImageUpload";

vi.mock("@pod/contexts/front/FormContext", () => ({
  useFormContext: () => ({
    artwork: { id: 1 },
    templateId: 1,
    direction: "ltr",
    langData: {
      translate: {
        choose_an_image: "选择图片",
        choose_another_image: "更换图片",
        re_customize: "重新定制",
      },
    },
  }),
}));
vi.mock("./components", () => ({ PhotoIcon: () => null, CropModal: () => null }));
vi.mock("antd", () => ({
  Button: ({
    children,
    htmlType,
    size,
  }: {
    children: ReactNode;
    htmlType: "button";
    size: string;
  }) => (
    <button type={htmlType} data-size={size}>
      {children}
    </button>
  ),
  Upload: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  Space: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  Tooltip: ({ children, title }: { children: ReactNode; title: string }) => (
    <div data-tooltip={title}>{children}</div>
  ),
}));
it("uses storefront locale for the visible buyer image control despite the Chinese legacy pack, with the same small button size", async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  const node = document.body.appendChild(document.createElement("div"));
  const root = createRoot(node);
  const layer = {
    layer_id: 1,
    type: "image",
    tools: { width: 100, height: 100 },
    property: { individuation_image: { option: 3 }, imageUpload: { type: 1 } },
  } as unknown as IArtworkLayer;
  const render = (locale: string, admin = false) =>
    root.render(
      <HostImageUpload
        layer={layer}
        cropEnabled={false}
        repositionEnabled={false}
        onChange={() => {}}
        onFileChange={() => {}}
        buyer={
          admin
            ? null
            : {
                pending: new Set(),
                upload: vi.fn(),
                labels: buyerUploadLabels(createShopT(locale)),
              }
        }
      />,
    );
  try {
    await act(async () => render("zh-CN", true));
    expect(node.querySelector("button")?.dataset.size).toBe("small");
    await act(async () => render("en"));
    expect(node.textContent).toBe("Choose image");
    expect(node.querySelector("[data-tooltip]")?.getAttribute("data-tooltip")).toBe(
      "PNG, JPEG or WebP · max 8 MB",
    );
    expect(node.querySelector("button")?.dataset.size).toBe("small");
    await act(async () => render("zh-CN"));
    expect(node.textContent).toBe("选择图片");
    expect(node.querySelector("button")?.dataset.size).toBe("small");
    layer.__uploaded_url = "/fixture.png";
    await act(async () => render("en"));
    expect(node.textContent).toContain("Change image");
    expect(node.querySelector('[aria-label="Remove uploaded image"]')).not.toBeNull();
    expect(node.querySelector('button[data-size="small"]')?.textContent).toBe("Change image");
    await act(async () => render("zh-TW"));
    expect(node.textContent).toContain("更換圖片");
    await act(async () => render("ar"));
    expect(node.textContent).toContain("غيّر الصورة");
  } finally {
    await act(async () => root.unmount());
    node.remove();
  }
});
