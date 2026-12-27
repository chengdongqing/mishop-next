import { expect, it, vi } from "vite-plus/test";
import { getDatabase } from "@/infrastructure/database";
import { saveLegalDocument } from "./repository";
vi.mock("@/infrastructure/database", () => ({ getDatabase: vi.fn() }));
it("anonymous, invalid inputs, and denied content-manager grant cannot write a document", async () => {
  const update = vi.fn(),
    insert = vi.fn();
  const tx = {
    select: vi.fn(() => ({
      from: () => ({ where: () => ({ for: async () => [{ allowed: false }] }) }),
    })),
    update,
    insert,
  };
  const transaction = vi.fn(async (fn) => fn(tx));
  vi.mocked(getDatabase).mockReturnValue({ transaction } as unknown as ReturnType<
    typeof getDatabase
  >);
  const draft = {
    kind: "terms",
    locale: "zh-CN",
    expectedRevision: 1,
    markdown: "# Fixture\n\nContent",
  };
  expect(await saveLegalDocument(null, draft)).toEqual({ ok: false, reason: "forbidden" });
  expect(await saveLegalDocument(1, { ...draft, locale: "invalid" })).toEqual({
    ok: false,
    reason: "invalid",
  });
  expect(transaction).not.toHaveBeenCalled();
  expect(await saveLegalDocument(2, draft)).toEqual({ ok: false, reason: "forbidden" });
  expect(update).not.toHaveBeenCalled();
  expect(insert).not.toHaveBeenCalled();
});
