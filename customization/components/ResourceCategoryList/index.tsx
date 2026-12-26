"use client";

import { AdminSearchGlyph } from "@/components/admin/search-icon";
import { useAdminT } from "@/i18n/admin/client";
import { CopyOutlined, DeleteOutlined, PlusOutlined, SearchOutlined } from "@ant-design/icons";
import { Input, Pagination, Row, Space } from "antd";
import type { KeyboardEvent } from "react";
import type { SimpleResourceCategory } from "@pod/types/resource";

type PaginationState = {
  onChange: (current: number, pageSize: number) => void;
  pageSize?: number;
  total?: number;
  current?: number;
};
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

/** Visual category list shared by local-filter and server-paginated resource
 * screens. Fetching, deletion confirmation and cloning stay with the caller. */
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
                <Pagination size="small" {...pagination} showTotal={undefined} />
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
