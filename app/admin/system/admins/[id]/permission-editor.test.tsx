// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vite-plus/test";
import PermissionEditor from "./permission-editor";
vi.mock("../actions", () => ({ updateAdministrator: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: vi.fn(), refresh: vi.fn() }) }));
it("管理员授权方式原生单选组切换到角色并返回自定义", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  try {
    await act(async () =>
      root.render(
        <PermissionEditor
          remove={false}
          target={{ id: 1, previous: null, roles: [{ id: 2, name: "测试角色", grants: {} }] }}
        />,
      ),
    );
    const [custom, role] = host.querySelectorAll<HTMLInputElement>('input[type="radio"]');
    expect(custom.checked).toBe(true);
    await act(async () => role.click());
    expect(role.checked).toBe(true);
    expect(custom.checked).toBe(false);
    expect(host.textContent).toContain("测试角色");
    await act(async () => custom.click());
    expect(custom.checked).toBe(true);
    expect(host.textContent).not.toContain("测试角色");
  } finally {
    await act(async () => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  }
});

vi.mock("next-intl", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next-intl")>()),
  useLocale: () => "zh-CN",
}));
vi.mock("@/modules/admin/appearance/store", () => ({ useResolvedAdminAppearance: () => "light" }));
