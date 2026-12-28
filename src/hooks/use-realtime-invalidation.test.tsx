// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vite-plus/test";
import { useRealtimeInvalidation } from "./use-realtime-invalidation";
const mock = vi.hoisted(() => {
  const handlers = new Map<string, (...args: unknown[]) => void>();
  const socket = {
    connected: false,
    active: true,
    on: (type: string, fn: (...args: unknown[]) => void) => handlers.set(type, fn),
    connect: vi.fn(),
    disconnect: vi.fn(),
    removeAllListeners: () => handlers.clear(),
  };
  return { handlers, socket, io: vi.fn(() => socket) };
});
vi.mock("socket.io-client", () => ({ io: mock.io }));

it("shares one connection, coalesces pushes, polls when disconnected and stops hidden/unmounted", async () => {
  vi.useFakeTimers();
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  let hidden = false;
  const visibility = vi
    .spyOn(document, "visibilityState", "get")
    .mockImplementation(() => (hidden ? "hidden" : "visible"));
  const storefront = vi.fn(async () => {});
  const payment = vi.fn(async () => {});
  function Widget() {
    useRealtimeInvalidation("storefront", storefront, { fallbackMs: 1000, connectedMs: 5000 });
    useRealtimeInvalidation("payment", payment, { fallbackMs: 1000, connectedMs: 5000 });
    return null;
  }
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  try {
    await act(async () => root.render(<Widget />));
    expect(mock.io).toHaveBeenCalledTimes(1);
    expect(storefront).toHaveBeenCalledTimes(1);
    expect(payment).toHaveBeenCalledTimes(1);
    mock.socket.connected = true;
    mock.handlers.get("connect")?.();
    mock.handlers.get("invalidate")?.("storefront");
    mock.handlers.get("invalidate")?.("storefront");
    await vi.advanceTimersByTimeAsync(250);
    expect(storefront).toHaveBeenCalledTimes(2);
    expect(payment).toHaveBeenCalledTimes(1);
    mock.socket.connected = false;
    mock.handlers.get("disconnect")?.();
    await vi.advanceTimersByTimeAsync(1001);
    expect(storefront).toHaveBeenCalledTimes(3);
    expect(payment).toHaveBeenCalledTimes(2);
    hidden = true;
    await vi.advanceTimersByTimeAsync(3000);
    expect(payment).toHaveBeenCalledTimes(2);
    hidden = false;
    document.dispatchEvent(new Event("visibilitychange"));
    await vi.advanceTimersByTimeAsync(0);
    expect(payment).toHaveBeenCalledTimes(3);
    await act(async () => root.unmount());
    expect(mock.socket.disconnect).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(5000);
    expect(payment).toHaveBeenCalledTimes(3);
  } finally {
    host.remove();
    visibility.mockRestore();
    vi.unstubAllGlobals();
    vi.useRealTimers();
  }
});
