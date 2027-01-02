"use client";
import Link from "next/link";
import type { ReactNode } from "react";
function CanonicalAdminLink(props: {
  href: string;
  className: string;
  "aria-current"?: "page";
  children: ReactNode;
}) {
  if (props.href === "/admin/products/dynamic-details") return <a {...props}>{props.children}</a>;
  return <Link {...props} />;
}
import { usePathname } from "next/navigation";
import {
  AdminNavigation as WorkspaceNavigation,
  type NavEntry,
} from "@/components/admin/workspace";
import { useAdminT } from "@/i18n/admin/client";
import type { AdminKey } from "@/i18n/admin/messages";

const items = [
  { href: "/admin", exact: true, label: "nav.overview", icon: "overview", permission: "overview" },
  { href: "/admin/products", label: "nav.productList", icon: "product", permission: "catalog" },
  { href: "/admin/customers", label: "nav.customers", icon: "customer", permission: "customers" },
] as const;
const groups = [
  {
    id: "customization",
    label: "nav.customization",
    icon: "customization",
    children: [
      { href: "/admin/customization/artworks", label: "nav.artworks", permission: "catalog" },
      {
        href: "/admin/customization/customized-products",
        label: "nav.customizedProducts",
        permission: "catalog",
      },
      {
        id: "customization-resources",
        label: "nav.customizationResources",
        icon: "resources",
        children: [
          {
            href: "/admin/customization/clipart-categories",
            label: "nav.clipart",
            permission: "catalog",
          },
          {
            href: "/admin/customization/font-categories",
            label: "nav.fontCategories",
            permission: "catalog",
          },
          {
            href: "/admin/customization/font-upload",
            label: "nav.fontUpload",
            permission: "catalog",
          },
          {
            href: "/admin/customization/additional-options",
            label: "nav.additionalOptions",
            permission: "catalog",
          },
          {
            href: "/admin/customization/additional-products",
            label: "nav.additionalProducts",
            permission: "catalog",
          },
          {
            href: "/admin/customization/color-categories",
            label: "nav.colors",
            permission: "catalog",
          },
          {
            href: "/admin/customization/multicolor-categories",
            label: "nav.multicolor",
            permission: "catalog",
          },
          {
            href: "/admin/customization/material-categories",
            label: "nav.materialCategories",
            permission: "catalog",
          },
          { href: "/admin/customization/map-styles", label: "nav.maps", permission: "catalog" },
        ],
      },
    ],
  },
  {
    id: "orders",
    label: "nav.orders",
    icon: "orders",
    children: [
      { href: "/admin/orders", label: "nav.orderList", permission: "orders" },
      { href: "/admin/after-sales", label: "nav.returns", permission: "fulfillment" },
    ],
  },
  {
    id: "operations",
    label: "nav.operations",
    icon: "resources",
    children: [
      { href: "/admin/categories", label: "nav.categories", permission: "catalog" },
      {
        href: "/admin/products/dynamic-details",
        label: "nav.dynamicDetails",
        permission: "catalogEdit",
      },
      { href: "/admin/reviews", label: "nav.reviews", permission: "reviews" },
      { href: "/admin/product-launches", label: "nav.productLaunches", permission: "launch" },
      { href: "/admin/flash-sales", label: "nav.flashSales", permission: "flash" },
      { href: "/admin/home", label: "nav.home", permission: "content" },
      { href: "/admin/legal", label: "nav.legal", permission: "legal" },
      { href: "/admin/videos", label: "nav.videos", permission: "videos" },
    ],
  },
  {
    id: "system",
    label: "nav.system",
    icon: "system",
    children: [
      { href: "/admin/system/admins", label: "nav.admins", permission: "system" },
      { href: "/admin/system/roles", label: "nav.roles", permission: "system" },
      { href: "/admin/system/permissions", label: "nav.permissions", permission: "system" },
      { href: "/admin/system/settings", label: "nav.settings", permission: "appearance" },
      { href: "/admin/logs", label: "nav.diagnostics", permission: "diagnostics" },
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
    catalogEdit?: boolean;
    orders: boolean;
    fulfillment: boolean;
    reviews: boolean;
    customers: boolean;
    content: boolean;
    launch: boolean;
    flash: boolean;
    legal: boolean;
    appearance: boolean;
    diagnostics: boolean;
    videos: boolean;
  };
}) {
  const pathname = usePathname(),
    t = useAdminT();

  const direct = items
    .filter((item) => permissions?.[item.permission])
    .map((item) => ({
      ...item,
      label: t(item.label),
      ...(item.href === "/admin/products"
        ? { exact: pathname.startsWith("/admin/products/dynamic-details") }
        : {}),
    }));
  type Permission = keyof NonNullable<typeof permissions>;
  type LocalEntry =
    | { href: string; label: AdminKey; permission: Permission; developmentOnly?: boolean }
    | {
        id: string;
        label: AdminKey;
        icon: import("@/components/admin/workspace").NavigationIcon;
        children: readonly LocalEntry[];
      };
  const translate = (item: LocalEntry): NavEntry[] => {
    if ("children" in item) {
      const children = item.children.flatMap(translate);
      return children.length
        ? [{ id: item.id, label: t(item.label), icon: item.icon, children }]
        : [];
    }
    return permissions?.[item.permission] &&
      (!item.developmentOnly || process.env.NODE_ENV === "development")
      ? [
          {
            href: item.href,
            label: t(item.label),
            exact:
              item.href === "/admin/products" &&
              pathname.startsWith("/admin/products/dynamic-details"),
          },
        ]
      : [];
  };
  const sections = groups
    .flatMap((group) => translate(group))
    .filter((entry): entry is Extract<NavEntry, { children: NavEntry[] }> => "children" in entry);
  const entries: NavEntry[] = [
    ...direct.filter((item) => item.href !== "/admin/customers"),
    ...sections.filter((section) => section.id === "orders"),
    ...direct.filter((item) => item.href === "/admin/customers"),
    ...sections.filter((section) => section.id === "customization"),
    ...sections.filter((section) => section.id !== "orders" && section.id !== "customization"),
  ];
  return (
    <WorkspaceNavigation
      pathname={pathname}
      entries={entries}
      Link={CanonicalAdminLink}
      label={t("nav.heading")}
      heading={t("nav.workspace")}
    />
  );
}
