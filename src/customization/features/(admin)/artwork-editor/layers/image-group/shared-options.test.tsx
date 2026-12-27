// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vite-plus/test";
import ImageGroup from "./index";
import UploadImageGroup from "../upload-image-group";
vi.mock("antd", () => ({
  Row: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  Tooltip: ({ children }: { children: React.ReactNode }) => children,
}));
it("general and upload-style choices use the same real UI while retaining distinct click semantics and captions", async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  const host = document.body.appendChild(document.createElement("div")),
    root = createRoot(host);
  const options = [
    { id: 1, name: "One", color: "#aaa", thumb_image_name: "Artwork A" },
    { id: 2, name: "Two", color: "#bbb", thumb_image_name: "Artwork B" },
  ];
  const normal = vi.fn(),
    upload = vi.fn();
  try {
    await act(async () =>
      root.render(
        <>
          <ImageGroup options={options} value={1} selectable onChange={normal} />
          <UploadImageGroup options={options} value={1} selectable onChange={upload} />
        </>,
      ),
    );
    const choices = [...host.querySelectorAll<HTMLElement>("[role=button]")];
    expect(choices).toHaveLength(4);
    expect(choices[0].className).toBe(choices[2].className);
    expect(choices[0].getAttribute("aria-pressed")).toBe("true");
    expect(choices[1].getAttribute("aria-pressed")).toBe("false");
    expect(host.textContent).toContain("Artwork A");
    await act(async () => {
      choices[0].click();
      choices[2].click();
      choices[3].dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
    });
    expect(normal).toHaveBeenCalledWith(1, options[0]);
    expect(upload).toHaveBeenCalledTimes(1);
    expect(upload).toHaveBeenCalledWith(2, options[1]);
  } finally {
    await act(async () => root.unmount());
    host.remove();
  }
});
