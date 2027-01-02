import { expect, it, vi } from "vite-plus/test";
import { awaitRpc, requestRpc } from "./request";
const notices = vi.hoisted(() => ({ warning: vi.fn(), error: vi.fn() }));
vi.mock("@pod/utils/notification", () => ({ notification: notices }));
it("returns only actual typed success data; failures retain message without invented HTTP status", async () => {
  expect(
    await requestRpc(
      async () => ({ ok: true as const, data: 7 }),
      (v) => v * 2,
    ),
  ).toEqual({ ok: true, data: 14 });
  await expect(
    requestRpc(
      async () => ({
        ok: false as const,
        error: { code: "FORBIDDEN" as const, message: "denied", requestId: "fixture" },
      }),
      (v) => v,
    ),
  ).rejects.toThrow("denied");
});
it("abort removes its listener without claiming a submitted server action was canceled", async () => {
  const controller = new AbortController();
  const add = vi.spyOn(controller.signal, "addEventListener"),
    remove = vi.spyOn(controller.signal, "removeEventListener");
  let complete!: (v: number) => void;
  const submitted = vi.fn(
    () =>
      new Promise<number>((resolve) => {
        complete = resolve;
      }),
  );
  const waiting = awaitRpc(submitted, { signal: controller.signal });
  await Promise.resolve();
  controller.abort();
  await expect(waiting).rejects.toMatchObject({ name: "AbortError" });
  expect(submitted).toHaveBeenCalledTimes(1);
  expect(add).toHaveBeenCalledTimes(1);
  expect(remove).toHaveBeenCalledTimes(1);
  complete(5);
  const fresh = awaitRpc(async () => 8);
  expect(await fresh).toBe(8);
});

it("shows a business conflict as a warning instead of a server failure", async () => {
  vi.clearAllMocks();
  await expect(
    requestRpc(
      async () => ({
        ok: false as const,
        error: {
          code: "CONFLICT" as const,
          message: "设计仍被商品使用，请先解除商品绑定",
          requestId: "fixture",
        },
      }),
      (v) => v,
      { conflictAsWarning: true },
    ),
  ).rejects.toMatchObject({ code: "CONFLICT" });
  expect(notices.warning).toHaveBeenCalledWith({
    message: "提示",
    description: "设计仍被商品使用，请先解除商品绑定",
  });
  expect(notices.error).not.toHaveBeenCalled();
});
