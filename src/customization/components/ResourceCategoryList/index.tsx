"use client";

import Pagination, { type PaginationProps } from "@/components/ui/pagination";
import { AdminSearchGlyph } from "@/components/admin/search-icon";
import { useAdminT } from "@/i18n/admin/client";
import { CopyOutlined, DeleteOutlined, PlusOutlined, SearchOutlined } from "@ant-design/icons";
import { App, Input, Row, Space } from "antd";
import { useState, type KeyboardEvent } from "react";
import type { SimpleResourceCategory } from "@pod/types/resource";
import type { ActionData } from "@pod/utils/request";

type PaginationState = PaginationProps & { onChange: NonNullable<PaginationProps["onChange"]> };
type Props = {
  categories: readonly Pick<SimpleResourceCategory, "id" | "name">[];
  selectedId: number | null;
  onSearch: (value: string) => void;
  onSelect: (id: number) => void;
  onDelete: (id: number) => void;
  onClone: (id: number) => void;
  pagination?: PaginationState;
};

type RowProps = Pick<Props, "onSelect" | "onDelete" | "onClone"> & {
  item: { id: number; name: string };
  selected: boolean;
  tree?: boolean;
  onAddChild?: (id: number) => void;
};

/** Flat and nested AntD tree rows share appearance and native keyboard buttons. */
export function ResourceCategoryRow({
  item,
  selected,
  onSelect,
  onDelete,
  onClone,
  tree = false,
  onAddChild,
}: RowProps) {
  const t = useAdminT();
  function stopTreeKeyboard(e: KeyboardEvent<HTMLButtonElement>) {
    if (tree && (e.key === "Enter" || e.key === " ")) e.stopPropagation();
  }
  return (
    <div
      data-resource-category-row
      data-selected={selected}
      className={`group/resource-row relative flex min-h-[38px] min-w-0 items-center gap-[4px] ${selected ? "bg-[var(--pod-admin-active)] text-[var(--pod-admin-action-text)] hover:bg-[var(--pod-admin-active-hover)]" : "hover:bg-[var(--pod-admin-hover)]"}`}
    >
      <button
        type="button"
        className={`min-w-0 flex-1 cursor-pointer truncate text-start ${tree ? "ps-[6px]" : "py-[8px] ps-[12px] pe-[2px]"}`}
        title={item.name}
        aria-pressed={selected}
        onKeyDown={stopTreeKeyboard}
        onClick={() => onSelect(item.id)}
      >
        {item.name}
      </button>
      <Space
        size={4}
        className={`z-1 me-[4px] flex-[0_0_auto] rounded-[3px] border border-[var(--pod-admin-border)] bg-[var(--pod-admin-surface)] px-[4px] opacity-0 transition-opacity duration-200 group-hover/resource-row:opacity-100 group-focus-within/resource-row:opacity-100 [@media(hover:none)]:opacity-100 ${tree ? "leading-[22px]" : ""}`}
      >
        <button
          type="button"
          title={t("common.delete")}
          aria-label={t("common.delete")}
          className="inline-grid size-[20px] cursor-pointer place-items-center rounded-sm hover:text-[var(--pod-admin-danger)] focus-visible:outline-[var(--pod-admin-focus)]"
          onKeyDown={stopTreeKeyboard}
          onClick={() => onDelete(item.id)}
        >
          <DeleteOutlined aria-hidden />
        </button>
        <button
          type="button"
          title={t("nativeLibrary.copy")}
          aria-label={t("nativeLibrary.copy")}
          className="inline-grid size-[20px] cursor-pointer place-items-center rounded-sm hover:text-[var(--pod-admin-action-text)] focus-visible:outline-[var(--pod-admin-focus)]"
          onKeyDown={stopTreeKeyboard}
          onClick={() => onClone(item.id)}
        >
          <CopyOutlined aria-hidden />
        </button>
        {onAddChild && (
          <button
            type="button"
            title={t("nativeLibrary.addChild")}
            aria-label={t("nativeLibrary.addChild")}
            className="inline-grid size-[20px] cursor-pointer place-items-center rounded-sm hover:text-[var(--pod-admin-action-text)]"
            onKeyDown={stopTreeKeyboard}
            onClick={() => onAddChild(item.id)}
          >
            <PlusOutlined aria-hidden />
          </button>
        )}
      </Space>
    </div>
  );
}

/** Presentation shared by local-filter and server-paginated resource screens. */
export default function ResourceCategoryList({
  categories,
  selectedId,
  onSearch,
  onSelect,
  onDelete,
  onClone,
  pagination,
}: Props) {
  const t = useAdminT();
  const rows = categories.length ? (
    categories.map((item) => {
      const selected = item.id === selectedId;
      return (
        <ResourceCategoryRow
          key={item.id}
          item={item}
          selected={selected}
          onSelect={onSelect}
          onDelete={onDelete}
          onClone={onClone}
        />
      );
    })
  ) : (
    <Row justify="center" className="mt-[40px]">
      {t("common.empty")}
    </Row>
  );

  return (
    <div
      className="min-h-0 min-w-0 border-e border-[var(--pod-admin-border)] pe-[8px]"
      data-resource-pane="categories"
    >
      <Input
        className="admin-search-control"
        allowClear
        size="large"
        placeholder={t("nativeLibrary.enter")}
        suffix={<AdminSearchGlyph classic={<SearchOutlined />} />}
        onChange={(e) => onSearch(e.target.value)}
      />
      {pagination ? (
        <div className="mt-[2px] flex min-h-0 min-w-0 flex-[1_1_auto] flex-col select-none">
          {categories.length ? (
            <>
              <div data-resource-category-scroll>{rows}</div>
              <Row data-resource-pagination justify="center" className="py-[10px]">
                <Pagination compact {...pagination} showTotal={false} />
              </Row>
            </>
          ) : (
            rows
          )}
        </div>
      ) : (
        <div
          className="mt-[2px] min-h-0 min-w-0 flex-[1_1_auto] select-none"
          data-resource-category-scroll
        >
          {rows}
        </div>
      )}
    </div>
  );
}

type ManagedProps = Omit<Props, "onSearch" | "onSelect" | "onDelete" | "onClone" | "pagination"> & {
  onSelect: (id: number | null) => void;
  onChange: () => void;
  deleteCategory: (id: number) => Promise<ActionData<boolean>>;
  cloneCategory: (id: number) => Promise<ActionData<unknown>>;
} & (
    | { pagination: PaginationState; onSearch: (value: string) => void }
    | { pagination?: undefined; onSearch?: undefined }
  );

export function ManagedResourceCategoryList({
  categories,
  selectedId,
  pagination,
  onSearch,
  onSelect,
  onChange,
  deleteCategory,
  cloneCategory,
}: ManagedProps) {
  const t = useAdminT();
  const { modal, notification } = App.useApp();
  const [keyword, setKeyword] = useState("");
  const visible = onSearch
    ? categories
    : categories
        .filter(({ name }) => name.toLowerCase().includes(keyword.toLowerCase()))
        .toSorted((a, b) => b.id - a.id);

  function handleDelete(id: number) {
    modal.confirm({
      title: t("nativeLibrary.deleteConfirm"),
      async onOk() {
        const { data } = await deleteCategory(id);
        if (data) {
          notification.success({
            message: t("nativeLibrary.success"),
            description: t("nativeLibrary.deleted"),
          });
          if (id === selectedId) onSelect(null);
        }
        onChange();
      },
    });
  }

  async function handleClone(id: number) {
    try {
      const { data } = await cloneCategory(id);
      if (data) {
        notification.success({
          message: t("nativeLibrary.success"),
          description: t("nativeLibrary.copied"),
        });
        onChange();
      }
    } catch {
      // The RPC adapter reports failed operations through the notification bridge.
    }
  }

  return (
    <ResourceCategoryList
      categories={visible}
      selectedId={selectedId}
      pagination={pagination}
      onSearch={onSearch ?? setKeyword}
      onSelect={onSelect}
      onDelete={handleDelete}
      onClone={handleClone}
    />
  );
}
