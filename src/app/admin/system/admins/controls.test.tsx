// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vite-plus/test";
import { emptyPermissions } from "@/modules/admin/admin-permissions";
import { AdministratorMoreActions, AdministratorPagination } from "./controls";
import { updateAdministrator } from "./actions";

vi.mock("./actions", () => ({ updateAdministrator: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({}) }));
vi.mock("next-intl", () => ({ useLocale: () => "zh-CN" }));
vi.mock("@/modules/admin/appearance/store", () => ({ useResolvedAdminAppearance: () => "light" }));
vi.mock("@/components/admin/more-actions", () => ({
  default: ({ items }: { items: { label: string; onClick: () => void }[] }) => (
    <button onClick={items[0].onClick}>{items[0].label}</button>
  ),
}));

it("撤销管理员身份保留原因、权限与角色校验，取消不提交，失败留在列表", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("matchMedia", () => ({
    matches: false,
    addListener() {},
    removeListener() {},
    addEventListener() {},
    removeEventListener() {},
  }));
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  const previous = { ...emptyPermissions, canReadOverview: true };
  const initialUrl = location.href;
  const click = async (button: HTMLElement) => act(async () => button.click());
  try {
    history.replaceState(null, "", "/admin/system/admins?q=test&permission=canReadOverview&page=3");
    await act(async () =>
      root.render(
        <>
          <AdministratorMoreActions id={17} name="测试" previous={previous} roleIds={[2, 9]} />
          <AdministratorPagination
            requested={3}
            current={2}
            total={40}
            size={20}
            view={{ keyword: "test", permission: "canReadOverview" }}
          />
        </>,
      ),
    );
    expect(location.search).toBe("?q=test&permission=canReadOverview&page=2");
    const menu = host.querySelector("button")!;
    await click(menu);
    const confirm = () =>
      document.querySelector<HTMLButtonElement>('button[aria-label="确认删除"]')!;
    expect(confirm().disabled).toBe(true);
    await click(document.querySelector<HTMLButtonElement>('button[aria-label="取消"]')!);
    expect(updateAdministrator).not.toHaveBeenCalled();
    await click(menu);
    const reason = document.querySelector("textarea")!;
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(
        reason,
        " 岗位调整 ",
      );
      reason.dispatchEvent(new Event("input", { bubbles: true }));
    });
    vi.mocked(updateAdministrator).mockResolvedValueOnce({ ok: false, error: "岗位已变化" });
    await click(confirm());
    expect(updateAdministrator).toHaveBeenCalledExactlyOnceWith({
      targetId: 17,
      previous,
      previousRoleIds: [2, 9],
      next: null,
      roleIds: [],
      reason: "岗位调整",
    });
    expect(document.querySelector('[role="alert"]')?.textContent).toContain("岗位已变化");
    expect(location.search).toBe("?q=test&permission=canReadOverview&page=2");
  } finally {
    await act(async () => root.unmount());
    history.replaceState(null, "", initialUrl);
    host.remove();
    vi.unstubAllGlobals();
  }
});
