"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Squares2X2Icon,
  CubeIcon,
  ChevronDownIcon,
  ClipboardDocumentListIcon,
  UserGroupIcon,
  RectangleGroupIcon,
  ShieldCheckIcon,
} from "@heroicons/react/24/outline";

const items = [
  { href: "/admin", label: "运营总览", Icon: Squares2X2Icon, permission: "overview" },
  { href: "/admin/products", label: "商品管理", Icon: CubeIcon, permission: "catalog" },
  { href: "/admin/customers", label: "客户管理", Icon: UserGroupIcon, permission: "customers" },
] as const;
const groups = [
  {
    label: "订单管理",
    Icon: ClipboardDocumentListIcon,
    children: [
      { href: "/admin/orders", label: "订单列表", permission: "orders" },
      { href: "/admin/after-sales", label: "售后管理", permission: "fulfillment" },
    ],
  },
  {
    label: "运营配置",
    Icon: RectangleGroupIcon,
    children: [
      { href: "/admin/categories", label: "分类与标签", permission: "catalog" },
      { href: "/admin/reviews", label: "评价管理", permission: "reviews" },
      { href: "/admin/home", label: "首页管理", permission: "content" },
      { href: "/admin/videos", label: "视频管理", permission: "videos" },
    ],
  },
  {
    label: "系统管理",
    Icon: ShieldCheckIcon,
    children: [
      { href: "/admin/system/admins", label: "管理员管理", permission: "system" },
      { href: "/admin/system/roles", label: "角色管理", permission: "system" },
      { href: "/admin/system/permissions", label: "权限清单", permission: "system" },
    ],
  },
] as const;
export default function AdminNavigation({
  permissions,
}: {
  permissions?: {
    system: boolean;
    overview: boolean;
    catalog: boolean;
    orders: boolean;
    fulfillment: boolean;
    reviews: boolean;
    customers: boolean;
    content: boolean;
    videos: boolean;
  };
}) {
  const pathname = usePathname();

  const active = (href: string) =>
    pathname === href || (href !== "/admin" && pathname.startsWith(href + "/"));
  const base = "flex w-full items-center gap-3 rounded-lg px-3 py-3 text-sm font-medium ";
  const tone = (on: boolean) =>
    on
      ? "bg-orange-50 text-[#ae4200]"
      : "text-neutral-600 hover:bg-neutral-100 hover:text-neutral-900";
  const direct = items
    .filter((i) => permissions?.[i.permission])
    .map(({ href, label, Icon }) => (
      <Link
        key={href}
        href={href}
        aria-current={active(href) ? "page" : undefined}
        className={base + tone(active(href))}
      >
        <Icon className="size-5" aria-hidden />
        {label}
      </Link>
    ));
  const sections = groups.map(({ label, Icon, children }, index) => {
    const visible = children.filter((i) => permissions?.[i.permission]);
    if (!visible.length) return null;
    const current = visible.some((i) => active(i.href));
    return (
      <Group
        key={label + pathname}
        id={"admin-nav-" + index}
        current={current}
        title={label}
        icon={<Icon className="size-5" aria-hidden />}
        classes={base + tone(current)}
      >
        {visible.map(({ href, label }) => (
          <Link
            key={href}
            href={href}
            aria-current={active(href) ? "page" : undefined}
            className={base + tone(active(href))}
          >
            {label}
          </Link>
        ))}
      </Group>
    );
  });
  const customer = direct.find((node) => node.key === "/admin/customers");
  return (
    <nav aria-label="后台模块" className="space-y-1">
      {direct.filter((node) => node !== customer)}
      {sections[0]}
      {customer}
      {sections.slice(1)}
    </nav>
  );
}
function Group({
  current,
  title,
  id,
  classes,
  icon,
  children,
}: {
  current: boolean;
  title: string;
  id: string;
  classes: string;
  icon: React.ReactNode;
  children: React.ReactNode;
}) {
  const [open, toggle] = useState(current);
  return (
    <div>
      <button
        type="button"
        className={classes + " cursor-pointer"}
        aria-expanded={open}
        aria-controls={id}
        onClick={() => toggle(!open)}
      >
        {icon}
        {title}
        <ChevronDownIcon
          aria-hidden
          className={"ml-auto size-4 transition-transform " + (open ? "rotate-180" : "")}
        />
      </button>
      <div hidden={!open} id={id} className="ml-5 mt-1 space-y-1 border-l border-neutral-200 pl-3">
        {children}
      </div>
    </div>
  );
}
