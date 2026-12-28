export type DraftNavigation = { id: number; name: string; href: string | null; items: number[] };
export type NavigationDraft = DraftNavigation[];

export function navigationSnapshot(data: {
  navs: { id: number; name: string; href: string | null }[];
  navItems: { parentId: number; productId: number }[];
}): NavigationDraft {
  return data.navs.map(({ id, name, href }) => ({
    id,
    name,
    href,
    items: data.navItems.filter((item) => item.parentId === id).map((item) => item.productId),
  }));
}
export const sameNavigationDraft = (a: NavigationDraft, b: NavigationDraft) =>
  JSON.stringify(a) === JSON.stringify(b);
