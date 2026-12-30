// @vitest-environment jsdom
import { act, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vite-plus/test";
import ImageUpload from "./ImageUpload";
import { imageUploadStyles } from "./image-upload-classes";
import type { IArtworkLayer } from "@pod/types/artwork";
import { NativeBuyerUploadContext } from "@pod/features/native-product-preview/NativeBuyerUploadContext";
const mock = vi.hoisted(() => ({
  context: { adminArtworkPreview: false, layers: [], direction: "ltr" },
  local: vi.fn(),
  effect: vi.fn(),
}));
it("anchors the remove and upload icons to each image control in both directions", () => {
  expect(imageUploadStyles.image_wrapper.split(" ")).toContain("relative");
  expect(imageUploadStyles.image_wrapper_upload.split(" ")).toContain("relative");
  expect(imageUploadStyles.image_wrapper_background.split(" ")).toContain("relative");
  expect(imageUploadStyles.removeBtn).toContain("-end-1.5");
});
vi.mock("@/i18n/admin/client", () => ({ useAdminT: () => (key: string) => key }));
vi.mock("@pod/contexts/front/FormContext", () => ({ useFormContext: () => mock.context }));
vi.mock("@pod/services/artwork", () => ({ handleImageEffect: mock.effect }));
vi.mock("@pod/utils/notification", () => ({ notification: undefined }));
vi.mock("@pod/components", () => ({ LazyContainer: () => null }));
vi.mock("./HostImageUpload", () => ({ default: () => <div data-testid="buyer-upload" /> }));
vi.mock("./components", () => ({
  CropModal: () => null,
  RepositionModal: () => null,
  PhotoIcon: () => null,
}));
vi.mock("./components/RepositionModal/useSetupDimensions", () => ({
  useSetupDimensions: () => {},
}));
vi.mock("./components/RepositionModal/filterDependentLayers", () => ({
  filterDependentLayers: () => [],
}));
vi.mock("./components/RepositionModal/handleSharedUploadReposition", () => ({
  handleSharedUploadReposition: () => {},
}));
vi.mock("@pod/utils/file", () => ({
  AcceptedImageFormats: "image/*",
  blobToBase64: mock.local,
  toPngIfHeic: async (file: File) => file,
  loadImage: async () => ({ width: 200, height: 200 }),
  compressImage: async (file: File) => file,
  blobToFile: vi.fn(),
  file2Png: vi.fn(),
  replaceFileExtension: vi.fn(),
}));
vi.mock("antd", () => ({
  Upload: ({
    beforeUpload,
    children,
  }: {
    beforeUpload: (file: File) => void;
    children: ReactNode;
  }) => (
    <div>
      <button
        aria-label="test-upload"
        onClick={() => beforeUpload(new File(["x"], "fixture.png", { type: "image/png" }))}
      />
      {children}
    </div>
  ),
  Button: ({ children }: { children: ReactNode }) => <button type="button">{children}</button>,
  Space: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  Spin: () => null,
  Tooltip: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}));
it("artwork editor preview uses local data only; unknown scope has no uploader; native buyer keeps scoped component", async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  const objectUrl = vi.fn(() => "blob:test"),
    revoke = vi.fn();
  const oldCreate = URL.createObjectURL,
    oldRevoke = URL.revokeObjectURL;
  URL.createObjectURL = objectUrl;
  URL.revokeObjectURL = revoke;
  const host = document.body.appendChild(document.createElement("div")),
    root = createRoot(host);
  const layer = {
    id: 1,
    layer_id: 1,
    type: "image",
    pid: 0,
    url: "example.png",
    tools: { width: 100, height: 100 },
    property: { imageUpload: { type: 1 } },
  } as unknown as IArtworkLayer;
  const onChange = vi.fn(),
    onFileChange = vi.fn();
  const render = () => (
    <ImageUpload
      layer={layer}
      cropEnabled={false}
      repositionEnabled={false}
      onChange={onChange}
      onFileChange={onFileChange}
    />
  );
  mock.local.mockResolvedValue("data:image/png;base64,eA==");
  try {
    await act(async () => root.render(render()));
    expect(host.querySelector("[role=alert]")).not.toBeNull();
    expect(host.querySelector('[aria-label="test-upload"]')).toBeNull();
    // Remount with actual artwork editor upload scope.
    await act(async () => root.render(null));
    mock.context.adminArtworkPreview = true;
    await act(async () => root.render(render()));
    await act(async () => {
      (host.querySelector('[aria-label="test-upload"]') as HTMLButtonElement).click();
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(onChange).toHaveBeenCalledWith("data:image/png;base64,eA==");
    expect(mock.local).toHaveBeenCalledTimes(1);
    expect(mock.effect).not.toHaveBeenCalled();
    expect(revoke).toHaveBeenCalledWith("blob:test");
    await act(async () =>
      root.render(
        <NativeBuyerUploadContext.Provider value={{ upload: vi.fn(), pending: new Set() }}>
          {render()}
        </NativeBuyerUploadContext.Provider>,
      ),
    );
    expect(host.querySelector('[data-testid="buyer-upload"]')).not.toBeNull();
  } finally {
    await act(async () => root.unmount());
    host.remove();
    URL.createObjectURL = oldCreate;
    URL.revokeObjectURL = oldRevoke;
    mock.context.adminArtworkPreview = false;
  }
});
