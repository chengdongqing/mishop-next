import { expect, it, vi } from "vite-plus/test";
const { database, revoke, committed } = vi.hoisted(() => ({
  database: vi.fn(),
  revoke: vi.fn(),
  committed: { value: false, observed: [] as boolean[] },
}));
vi.mock("@/modules/auth/session", () => ({ currentUserId: async () => 42 }));
vi.mock("@/infrastructure/database", () => ({ getDatabase: database }));
vi.mock("@/infrastructure/realtime", () => ({ revokeRealtimeIdentity: revoke }));
import { changeAdministrator, changeRole } from "./administrators";
import { emptyPermissions } from "./admin-permissions";
const previous = { ...emptyPermissions, canReadCatalog: true, canReadOverview: true };
const next = { ...previous, canReadOverview: false };
const owner = { ...previous, canManageAdministrators: true };
function fixture(reads: unknown[][], rollback = false) {
  committed.value = false;
  committed.observed = [];
  revoke.mockReset().mockImplementation(async () => {
    committed.observed.push(committed.value);
  });
  const chain = () => ({
    where: () => chain(),
    orderBy: () => chain(),
    from: () => chain(),
    for: async () => reads.shift() ?? [],
  });
  const mutation = { where: async () => {}, set: () => mutation, values: async () => {} };
  const tx = {
    select: chain,
    delete: () => mutation,
    insert: () => mutation,
    update: () => mutation,
  };
  database.mockReturnValue({
    transaction: async (callback: (tx: unknown) => Promise<unknown>) => {
      const result = await callback(tx);
      if (rollback) throw Error("rollback");
      committed.value = true;
      return result;
    },
  });
}
it("individual permission change revokes only committed target identity; failed/rolled-back or no-op change does not revoke", async () => {
  const fields = { targetId: 7, previous, next, reason: "fixture" };
  fixture([[owner], [], [{ id: 7, enabled: true }], [previous], []]);
  expect((await changeAdministrator(fields)).ok).toBe(true);
  expect(revoke).toHaveBeenCalledExactlyOnceWith(7);
  expect(committed.observed).toEqual([true]);
  fixture([[owner], [], [{ id: 7, enabled: true }], [previous], []], true);
  await expect(changeAdministrator(fields)).rejects.toThrow("rollback");
  expect(revoke).not.toHaveBeenCalled();
  fixture([[owner], [], [{ id: 7, enabled: true }], [previous], []]);
  expect((await changeAdministrator({ ...fields, next: previous })).ok).toBe(false);
  expect(revoke).not.toHaveBeenCalled();
});
it("role update revokes only members whose effective grant actually changed, not unaffected combined-role member", async () => {
  const roles = [
    { id: 1, revision: 1, name: "fixture-role", grants: previous },
    { id: 2, revision: 1, name: "also-overview", grants: previous },
  ];
  const members = [{ userId: 7 }, { userId: 8 }];
  fixture([
    [owner],
    roles,
    members,
    [previous],
    [{ roleId: 1 }],
    [previous],
    [{ roleId: 1 }, { roleId: 2 }],
  ]);
  const result = await changeRole({
    action: "save",
    id: 1,
    revision: 1,
    expectedMembers: 2,
    name: "fixture-role",
    grants: next,
  });
  expect(result.ok).toBe(true);
  expect(revoke).toHaveBeenCalledExactlyOnceWith(7);
  expect(committed.observed).toEqual([true]);
});
