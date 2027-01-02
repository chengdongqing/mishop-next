import { expect, it, vi } from "vite-plus/test";
import { createOrderNumber, insertWithOrderNumber } from "./order-number";

it("creates a fixed-width numeric UTC timestamp with a six-digit random suffix", () => {
  expect(createOrderNumber(new Date("2027-01-02T04:00:05.123Z"), 7)).toBe("20270102040005000007");
  expect(createOrderNumber()).toMatch(/^\d{20}$/);
});
it("retries a unique index collision but propagates unrelated errors", async () => {
  const duplicate = Object.assign(new Error("duplicate order number"), { code: "ER_DUP_ENTRY" });
  const insert = vi.fn().mockRejectedValueOnce({ cause: duplicate }).mockResolvedValueOnce(42);
  await expect(insertWithOrderNumber(insert)).resolves.toBe(42);
  expect(insert).toHaveBeenCalledTimes(2);
  expect(insert.mock.calls.every(([n]) => /^\d{20}$/.test(n))).toBe(true);
  const fail = vi.fn().mockRejectedValue(new Error("connection unavailable"));
  await expect(insertWithOrderNumber(fail)).rejects.toThrow("connection unavailable");
  expect(fail).toHaveBeenCalledTimes(1);
});
