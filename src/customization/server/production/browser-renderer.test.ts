import { describe, it, expect, vi } from "vite-plus/test";
import { renderWithBrowser } from "./browser-renderer";
import type { PrintPlan } from "./plan";
const mocks = vi.hoisted(() => ({
  launch: vi.fn(),
  goto: vi.fn(),
  ready: vi.fn(),
  evaluate: vi.fn(),
  close: vi.fn(),
}));
vi.mock("playwright-core", () => ({ chromium: { launch: mocks.launch } }));
const plan = {
  event: { eventId: "fixture" },
  regions: [{ printAreaId: 1, widthPx: 400, heightPx: 300 }],
} as unknown as PrintPlan;
const config = { podOrigin: "http://localhost:3000", renderSecret: "fixture-no-real-secret" };
function mockBrowser() {
  mocks.close.mockReset();
  mocks.goto.mockResolvedValue({ ok: () => true });
  mocks.ready.mockResolvedValue(undefined);
  mocks.evaluate.mockResolvedValue({
    widthPx: 400,
    heightPx: 300,
    dataUrl: "data:image/png;base64,AA==",
  });
  mocks.launch.mockResolvedValue({
    close: mocks.close,
    newContext: async () => ({
      newPage: async () => ({
        on() {},
        route() {},
        goto: mocks.goto,
        waitForFunction: mocks.ready,
        evaluate: mocks.evaluate,
      }),
    }),
  });
}
describe("private renderer failure classifications", () => {
  it("distinguishes HTTP, readiness and exact known SVG failures without exposing raw error", async () => {
    mockBrowser();
    mocks.goto.mockResolvedValueOnce({ ok: () => false });
    await expect(renderWithBrowser(config, plan, "/test/chrome")).rejects.toMatchObject({
      code: "renderer_route",
    });
    mocks.ready.mockRejectedValueOnce(new Error("private browser timeout details"));
    await expect(renderWithBrowser(config, plan, "/test/chrome")).rejects.toMatchObject({
      code: "renderer_ready",
    });
    mocks.evaluate.mockRejectedValueOnce(
      new Error(
        "page.evaluate: Error: native rendered layer membership differs from approved selection",
      ),
    );
    await expect(renderWithBrowser(config, plan, "/test/chrome")).rejects.toMatchObject({
      code: "renderer_membership",
    });
    mocks.evaluate.mockRejectedValueOnce(
      new Error("page.evaluate: Error: text exceeds approved layer bounds"),
    );
    await expect(renderWithBrowser(config, plan, "/test/chrome")).rejects.toMatchObject({
      code: "renderer_text_bounds",
    });
    expect(mocks.close).toHaveBeenCalledTimes(4);
  });
  it("always shuts down and returns only validated regional output", async () => {
    mockBrowser();
    await expect(renderWithBrowser(config, plan, "/test/chrome")).resolves.toEqual(
      new Map([[1, Buffer.from([0])]]),
    );
    mocks.evaluate.mockResolvedValueOnce({
      widthPx: 10,
      heightPx: 20,
      dataUrl: "data:image/png;base64,AA==",
    });
    await expect(renderWithBrowser(config, plan, "/test/chrome")).rejects.toMatchObject({
      code: "output_dimensions",
    });
    expect(mocks.close).toHaveBeenCalledTimes(2);
  });
});
