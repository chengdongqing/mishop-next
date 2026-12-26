"use client";

import { useId, useState, type ComponentType, type ReactNode } from "react";
import { Icon, type NavigationIcon } from "@/components/icons/navigation";
import styles from "./navigation.module.css";

export type { NavigationIcon } from "@/components/icons/navigation";
export type NavLink = { href: string; label: string; icon?: NavigationIcon; exact?: boolean };
export type NavGroup = { id: string; label: string; icon: NavigationIcon; children: NavEntry[] };
export type NavEntry = NavLink | NavGroup;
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
  const renderLink = (item: NavLink, child = false) => {
    const active = isNavigationActive(pathname, item);
    return (
      <Link
        key={item.href}
        href={item.href}
        className={styles.row}
        aria-current={active ? "page" : undefined}
      >
        {!child && item.icon && <Icon name={item.icon} className={styles.icon} />}
        <span className={styles.label}>{item.label}</span>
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
      renderLink(item, depth > 0)
    );
  return (
    <aside className={[styles.sidebar, className].filter(Boolean).join(" ")}>
      <p className={styles.heading}>{heading}</p>
      <nav aria-label={label} className={styles.nav}>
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
    <div className={depth > 0 ? styles.nestedGroup : undefined}>
      <button
        type="button"
        className={styles.row}
        data-current={current ? "true" : undefined}
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen((value) => !value)}
      >
        <Icon name={group.icon} className={styles.icon} />
        <span className={styles.label}>{group.label}</span>
        <Icon name="chevron" className={styles.chevron} />
      </button>
      <div hidden={!open} id={id} className={styles.children}>
        {children}
      </div>
    </div>
  );
}

export { AdminHeader, AdminFooter, AdminLayout, adminLayoutTokens } from "./layout";
