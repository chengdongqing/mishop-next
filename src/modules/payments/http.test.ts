import { it, expect, vi } from "vite-plus/test";
import { POST as wechat } from "@/app/api/notify/wechat/route";
import { POST as alipay } from "@/app/api/notify/alipay/route";
import { POST as mipay } from "@/app/api/notify/mipay/route";
import { POST as refund } from "@/app/api/notify/wechat/refund/route";
vi.mock("@/infrastructure/database", () => ({
  getDatabase: () => {
    throw Error("No DB access in disabled payment routes");
  },
}));
it("fails closed without keys and rejects every former demo callback", async () => {
  vi.stubEnv("MISHOP_PAYMENT_ENABLED", "false");
  try {
    const request = () =>
      new Request("https://example.com/api/notify/wechat?out_trade_no=123", {
        method: "POST",
        body: "out_trade_no=123",
        headers: { "content-type": "application/x-www-form-urlencoded" },
      });
    expect((await wechat(request())).status).toBe(503);
    expect((await alipay(request())).status).toBe(503);
    expect((await refund(request())).status).toBe(503);
    expect((await mipay()).status).toBe(410);
  } finally {
    vi.unstubAllEnvs();
  }
});
