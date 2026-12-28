import { describe, expect, it } from "vite-plus/test";
import {
  canManageCampaign,
  combineRoles,
  emptyPermissions,
  permissionTemplates,
  permissions,
  togglePermission,
  validGrant,
} from "./admin-permissions";
import { permissionFields } from "./permission-fields";
describe("independent administration permissions", () => {
  it("maps each declared grant to a DB column and keeps sensitive grants opt-in", () => {
    expect(Object.keys(permissionFields).sort()).toEqual(permissions.map((x) => x.key).sort());
    for (const template of Object.values(permissionTemplates)) {
      const grant = { ...emptyPermissions, ...template.grant };
      expect(validGrant(grant)).toBe(true);
      expect(grant.canReadDiagnostics).toBe(false);
      expect(grant.canManageAppearance).toBe(false);
    }
  });
  it("preserves cross-role campaign dependencies without granting unrelated permissions", () => {
    const content = {
      ...emptyPermissions,
      canManageContent: true,
      canManageLegal: true,
      canManageLaunches: true,
      canManageFlashSales: true,
    };
    const catalog = {
      ...emptyPermissions,
      canReadCatalog: true,
      canEditCatalog: true,
      canPublish: true,
    };
    expect(canManageCampaign(content, content.canManageLaunches)).toBe(false);
    expect(canManageCampaign(catalog, catalog.canManageLaunches)).toBe(false);
    const effective = combineRoles([{ grants: content }, { grants: catalog }]);
    expect(canManageCampaign(effective, effective.canManageLaunches)).toBe(true);
    expect(canManageCampaign(effective, effective.canManageFlashSales)).toBe(true);
    expect(canManageCampaign(effective, false)).toBe(false);
    expect(togglePermission(effective, "canManageLaunches", false).canManageFlashSales).toBe(true);
    expect(togglePermission(emptyPermissions, "canReadDiagnostics", true).canManageAppearance).toBe(
      false,
    );
  });
});
