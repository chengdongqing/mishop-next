"use client";

import { Radio, Button, Tooltip } from "antd";
import {
  ListBulletIcon,
  Squares2X2Icon,
  ArrowPathIcon,
  ArrowDownLeftIcon,
  PlusIcon,
} from "@heroicons/react/24/outline";
import { useRouter } from "next/navigation";
import type { ReactNode, MouseEventHandler } from "react";
import { useAdminT } from "@/i18n/admin/client";
import SegmentedControl from "@/components/ui/segmented-control";
import { useRouteLoading } from "@/components/ui/pagination/route-loading";

export type CollectionViewMode = "grid" | "list";

export function AdminViewSwitcher({
  value,
  onChange,
  label,
  gridLabel,
  listLabel,
}: {
  value: CollectionViewMode;
  onChange: (value: CollectionViewMode) => void;
  label: string;
  gridLabel?: string;
  listLabel?: string;
}) {
  const t = useAdminT();
  const grid = gridLabel ?? t("catalog.grid"),
    list = listLabel ?? t("catalog.list");
  return (
    <SegmentedControl
      as={Radio.Group}
      data-admin-view-switch
      aria-label={label}
      className="w-fit shrink-0"
      value={value}
      optionType="button"
      onChange={(event) => onChange(event.target.value === "grid" ? "grid" : "list")}
    >
      <Radio.Button value="grid" aria-label={grid}>
        <Tooltip title={grid}>
          <Squares2X2Icon className="size-5 shrink-0" aria-hidden="true" />
        </Tooltip>
      </Radio.Button>
      <Radio.Button value="list" aria-label={list}>
        <Tooltip title={list}>
          <ListBulletIcon className="size-5 shrink-0" aria-hidden="true" />
        </Tooltip>
      </Radio.Button>
    </SegmentedControl>
  );
}

export function AdminRefreshButton({
  loading,
  onRefresh,
}: {
  loading?: boolean;
  onRefresh: () => void;
}) {
  const t = useAdminT();
  return (
    <Button
      size="middle"
      className="h-10! inline-flex! items-center! justify-center! px-3! text-[13px]! leading-none! [&>.ant-btn-icon]:inline-flex [&>.ant-btn-icon]:items-center"
      icon={
        <ArrowPathIcon
          className={`size-4 shrink-0${loading ? " motion-safe:animate-spin" : ""}`}
          aria-hidden="true"
        />
      }
      aria-busy={loading || undefined}
      aria-disabled={loading || undefined}
      onClick={() => {
        if (!loading) onRefresh();
      }}
    >
      {t("common.refresh")}
    </Button>
  );
}

export function AdminRouteRefreshButton() {
  const router = useRouter();
  const state = useRouteLoading();
  return (
    <AdminRefreshButton
      loading={state?.pending}
      onRefresh={() => {
        if (state) state.start(() => router.refresh());
        else router.refresh();
      }}
    />
  );
}

type CollectionActionProps = {
  href?: string;
  // For static actions that do not retain the list, use the canonical page
  // directly instead of the parallel detail slot's client interception.
  documentNavigation?: boolean;
  onClick?: () => void;
  disabled?: boolean;
} & ({ kind: "create"; children?: never } | { kind: "import"; children: ReactNode });

export function AdminCollectionAction(props: CollectionActionProps) {
  return props.href && !props.documentNavigation ? (
    <RouteCollectionAction {...props} href={props.href} />
  ) : (
    <CollectionActionButton {...props} />
  );
}

function CollectionActionButton({
  kind,
  children,
  href,
  disabled,
  onClick,
}: Omit<CollectionActionProps, "onClick"> & { onClick?: MouseEventHandler<HTMLElement> }) {
  const t = useAdminT();
  const Icon = kind === "create" ? PlusIcon : ArrowDownLeftIcon;
  return (
    <Button
      type={kind === "create" ? "primary" : "default"}
      size="middle"
      href={href}
      disabled={disabled}
      icon={<Icon className="size-4 shrink-0" aria-hidden="true" />}
      onClick={onClick}
    >
      {kind === "create" ? t("common.addNew") : children}
    </Button>
  );
}

function RouteCollectionAction(props: CollectionActionProps & { href: string }) {
  const router = useRouter();
  return (
    <CollectionActionButton
      {...props}
      onClick={(event) => {
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0)
          return;
        event.preventDefault();
        router.push(props.href);
      }}
    />
  );
}
