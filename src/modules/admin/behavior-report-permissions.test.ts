import { expect, it, vi } from "vite-plus/test";
const { grant, db } = vi.hoisted(() => ({
  grant: vi.fn(),
  db: vi.fn(() => {
    throw Error("authorized-read-started");
  }),
}));
vi.mock("./catalog", () => ({ requireCatalogReader: grant }));
vi.mock("@/infrastructure/database", () => ({ getDatabase: db }));
vi.mock("next/navigation", () => ({
  forbidden: () => {
    throw Error("forbidden");
  },
}));
import { refreshBehaviorReport } from "@/app/admin/behavior-actions";
it("direct action cannot bypass aggregate authorization by omitting filters", async () => {
  grant.mockResolvedValue({
    canReadBehavior: true,
    canReadCustomers: true,
    canReadOverview: false,
  });
  await expect(refreshBehaviorReport()).rejects.toThrow("forbidden");
  await expect(
    refreshBehaviorReport(undefined, 1, { period: "day", date: "2026-01-01" }),
  ).rejects.toThrow("forbidden");
  expect(db).not.toHaveBeenCalled();
  await expect(refreshBehaviorReport(48)).rejects.toThrow("authorized-read-started");
});
it("individual reports require customer and behavior access; aggregate requires both overview and behavior", async () => {
  db.mockClear();
  grant.mockResolvedValue({
    canReadBehavior: true,
    canReadCustomers: false,
    canReadOverview: true,
  });
  await expect(refreshBehaviorReport(48)).rejects.toThrow("forbidden");
  expect(db).not.toHaveBeenCalled();
  await expect(refreshBehaviorReport()).rejects.toThrow("authorized-read-started");
  grant.mockResolvedValue({
    canReadBehavior: false,
    canReadCustomers: true,
    canReadOverview: true,
  });
  await expect(refreshBehaviorReport(48)).rejects.toThrow("forbidden");
  await expect(refreshBehaviorReport()).rejects.toThrow("forbidden");
  await expect(refreshBehaviorReport(0)).rejects.toThrow("客户编号无效");
});
