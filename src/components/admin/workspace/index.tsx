"use client";

import { useId, useState, type ComponentType, type ReactNode } from "react";
import { Icon, type NavigationIcon } from "@/components/icons/navigation";

export type { NavigationIcon } from "@/components/icons/navigation";
export type NavLink = { href: string; label: string; icon?: NavigationIcon; exact?: boolean };
export type NavGroup = { id: string; label: string; icon: NavigationIcon; children: NavEntry[] };
export type NavEntry = NavLink | NavGroup;
const navRowClass =
  "group/nav-row box-border flex min-h-[44px] w-full cursor-pointer items-center rounded-[8px] border-0 bg-transparent py-[12px] text-start text-[14px] leading-[20px] font-medium text-[#525252] no-underline hover:bg-[#f5f5f5] hover:text-[#171717] aria-[current=page]:bg-[#fff7ed] aria-[current=page]:text-[#ae4200] data-[current=true]:bg-[#fff7ed] data-[current=true]:text-[#ae4200] focus-visible:outline-2 focus-visible:outline-offset-[2px] focus-visible:outline-[#b54700]";
const iconClass = "size-[20px] flex-[0_0_20px]";
const labelClass = "min-w-0 flex-1 truncate";
const childrenClass =
  "mt-[4px] flex flex-col gap-[4px] border-s border-dotted border-[var(--color-border,#e5e5e5)] [&[hidden]]:hidden";
type LinkProps = { href: string; className: string; "aria-current"?: "page"; children: ReactNode };

export function isNavigationActive(pathname: string, item: NavLink) {
  return pathname === item.href || (!item.exact && pathname.startsWith(item.href + "/"));
}

export function isEntryActive(pathname: string, item: NavEntry): boolean {
  return "children" in item
    ? item.children.some((child) => isEntryActive(pathname, child))
    : isNavigationActive(pathname, item);
}

export function AdminNavigation({
  pathname,
  entries,
  Link,
  className,
  label = "后台模块",
  heading = "工作空间",
}: {
  pathname: string;
  entries: NavEntry[];
  Link: ComponentType<LinkProps>;
  className?: string;
  label?: string;
  heading?: string;
}) {
  const renderLink = (item: NavLink, depth = 0) => {
    const active = isNavigationActive(pathname, item);
    return (
      <Link
        key={item.href}
        href={item.href}
        className={
          depth > 1 ? `${navRowClass} gap-[12px] px-[8px]` : `${navRowClass} gap-[12px] px-[12px]`
        }
        aria-current={active ? "page" : undefined}
      >
        {depth === 0 && item.icon && <Icon name={item.icon} className={iconClass} />}
        <span className={labelClass}>{item.label}</span>
      </Link>
    );
  };
  const renderEntry = (item: NavEntry, depth = 0): ReactNode =>
    "children" in item ? (
      <Group
        key={item.id + pathname}
        group={item}
        depth={depth}
        current={isEntryActive(pathname, item)}
      >
        {item.children.map((child) => renderEntry(child, depth + 1))}
      </Group>
    ) : (
      renderLink(item, depth)
    );
  return (
    <aside
      data-admin-navigation
      className={[
        "box-border w-[200px] min-w-0 overflow-x-hidden overflow-y-auto bg-white px-[16px] py-[32px] text-[#525252] [@media(min-width:901px)]:sticky [@media(min-width:901px)]:top-[var(--admin-sticky-header-offset,65px)] [@media(min-width:901px)]:max-h-[calc(100dvh-var(--admin-sticky-header-offset,65px))] [@media(min-width:901px)]:self-start",
        className,
      ]
        .filter(Boolean)
        .join(" ")}
    >
      <p className="m-0 mb-[16px] px-[12px] text-[12px] leading-[16px] font-semibold tracking-[0.05em] text-[#737373]">
        {heading}
      </p>
      <nav aria-label={label} className="flex flex-col gap-[4px]">
        {entries.map((item) => renderEntry(item))}
      </nav>
    </aside>
  );
}

function Group({
  group,
  current,
  depth,
  children,
}: {
  group: NavGroup;
  current: boolean;
  depth: number;
  children: ReactNode;
}) {
  const id = useId();
  const [open, setOpen] = useState(current);
  return (
    <div>
      <button
        type="button"
        className={
          depth > 0 ? `${navRowClass} gap-[6px] px-[8px]` : `${navRowClass} gap-[12px] px-[12px]`
        }
        data-current={current ? "true" : undefined}
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen((value) => !value)}
      >
        <Icon name={group.icon} className={depth > 0 ? "size-[16px] flex-[0_0_16px]" : iconClass} />
        <span className={labelClass}>{group.label}</span>
        <Icon
          name="chevron"
          className="ms-auto size-[16px] flex-[0_0_16px] transition-transform duration-150 group-aria-expanded/nav-row:rotate-180 motion-reduce:transition-none"
        />
      </button>
      <div
        hidden={!open}
        id={id}
        className={
          depth > 0 ? `${childrenClass} ms-[8px] ps-[5px]` : `${childrenClass} ms-[20px] ps-[12px]`
        }
      >
        {children}
      </div>
    </div>
  );
}

export { AdminHeader, AdminFooter, AdminLayout, adminLayoutTokens } from "./layout";
