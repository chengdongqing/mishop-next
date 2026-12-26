import { renderToString, renderToStaticMarkup } from "react-dom/server";
import type { ReactNode } from "react";
import { expect, it, vi } from "vite-plus/test";
import { Button, ConfigProvider, Form, Input } from "antd";
import AdminAntdStyleRegistry from "./antd-style-registry";
import {
  darkOperationsAdminTheme,
  operationsAdminTheme,
} from "@pod/features/standalone/admin-theme";

const captured = vi.hoisted(() => ({ insert: undefined as (() => ReactNode) | undefined }));
vi.mock("next/navigation", () => ({
  useServerInsertedHTML: (fn: () => ReactNode) => {
    captured.insert = fn;
  },
}));
function Controls({ dark }: { dark: boolean }) {
  return (
    <ConfigProvider
      direction={dark ? "rtl" : "ltr"}
      theme={dark ? darkOperationsAdminTheme : operationsAdminTheme}
    >
      <Button type="primary">Save</Button>
      <Form>
        <Form.Item label="Name">
          <Input />
        </Form.Item>
      </Form>
    </ConfigProvider>
  );
}
it("injects real themed AntD rules in the server flush before hydration and does not re-emit unchanged rules", () => {
  const bare = renderToString(<Controls dark={false} />);
  expect(bare).toContain("ant-btn");
  expect(bare).not.toContain("<style");
  for (const dark of [false, true]) {
    const html = renderToString(
      <AdminAntdStyleRegistry>
        <Controls dark={dark} />
      </AdminAntdStyleRegistry>,
    );
    expect(html).toContain("ant-btn");
    const flush = captured.insert!;
    const style = renderToStaticMarkup(flush());
    expect(style).toContain("data-admin-antd-ssr");
    expect(style).toContain(".ant-btn");
    expect(style).toContain(".ant-form");
    expect(style).toContain(".ant-input");
    expect(style).toContain('data-rc-order="prepend"');
    expect(style).toContain(dark ? "#e9e9eb" : "#333333");
    expect(flush()).toBeNull();
  }
});

it("flushes newly rendered controls for a later Suspense boundary without repeating the earlier style chunk", async () => {
  const { Suspense } = await import("react");
  const { renderToPipeableStream } = await import("react-dom/server");
  const { PassThrough } = await import("node:stream");
  let ready = false;
  let release = () => {};
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  function DeferredFields() {
    if (!ready) throw gate;
    return (
      <Form>
        <Form.Item label="Later">
          <Input />
        </Form.Item>
      </Form>
    );
  }
  const chunks: string[] = [];
  const output = new PassThrough();
  output.resume();
  await new Promise<void>((resolve, reject) => {
    const stream = renderToPipeableStream(
      <AdminAntdStyleRegistry>
        <ConfigProvider theme={operationsAdminTheme}>
          <Button type="primary">Save</Button>
          <Suspense fallback={<div>Loading fields</div>}>
            <DeferredFields />
          </Suspense>
        </ConfigProvider>
      </AdminAntdStyleRegistry>,
      {
        onShellReady() {
          try {
            chunks.push(renderToStaticMarkup(captured.insert!()));
            stream.pipe(output);
            ready = true;
            release();
          } catch (error) {
            reject(error);
          }
        },
        onAllReady() {
          try {
            chunks.push(renderToStaticMarkup(captured.insert!()));
            expect(captured.insert!()).toBeNull();
            resolve();
          } catch (error) {
            reject(error);
          }
        },
        onError(error) {
          reject(error);
        },
      },
    );
  });
  expect(chunks[0]).toContain(".ant-btn-primary");
  expect(chunks[0]).not.toContain(".ant-input");
  expect(chunks[1]).toContain(".ant-input");
  expect(chunks[1]).toContain(".ant-form");
  expect(chunks[1]).not.toContain(".ant-btn-primary");
});
