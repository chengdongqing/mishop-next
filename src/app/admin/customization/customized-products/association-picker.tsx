"use client";

import Pagination from "@/components/ui/pagination";
import { AdminSubmitSearch } from "@/components/admin/search-icon";
import { Empty, Modal } from "antd";
import { PictureOutlined } from "@ant-design/icons";
import { campaignSearchClass } from "./list-layout";

export type AssociationItem = { id: number; name: string; imageUrl?: string; description?: string };

/** Original POD product/artwork modal structure: searchable four-column
 * thumbnail cards and pagination. Selection is draft-only, not publication. */
export default function AssociationPicker({
  open,
  title,
  placeholder,
  query,
  onQueryChange,
  onSearch,
  onCancel,
  loading,
  items,
  page,
  pageSize,
  total,
  onPageChange,
  onSelect,
  emptyMessage,
}: {
  open: boolean;
  title: string;
  placeholder: string;
  query: string;
  onQueryChange: (value: string) => void;
  onSearch: (value: string) => void;
  onCancel: () => void;
  loading: boolean;
  items: AssociationItem[];
  page: number;
  pageSize: number;
  total: number;
  onPageChange: (page: number) => void;
  onSelect: (id: number) => void;
  emptyMessage?: string;
}) {
  return (
    <Modal
      open={open}
      title={title}
      width="min(1000px, 95vw)"
      onCancel={onCancel}
      footer={null}
      destroyOnHidden
    >
      <AdminSubmitSearch
        className={campaignSearchClass}
        allowClear
        placeholder={placeholder}
        aria-label={placeholder}
        value={query}
        onChange={(e) => onQueryChange(e.target.value)}
        onSearch={onSearch}
      />
      {loading ? (
        <div aria-busy="true" className="my-5 grid grid-cols-4 gap-4 max-[768px]:grid-cols-2">
          {Array.from({ length: Math.min(pageSize, 12) }, (_, i) => (
            <div
              key={i}
              className="min-w-0 rounded-lg border border-[var(--pod-admin-border)] p-2.5"
            >
              <div className="aspect-square rounded bg-neutral-100 motion-safe:animate-pulse" />
              <div className="mt-2.5 h-10 rounded bg-neutral-100 motion-safe:animate-pulse" />
            </div>
          ))}
        </div>
      ) : items.length ? (
        <>
          <div className="my-5 grid grid-cols-4 gap-4 max-[768px]:grid-cols-2">
            {items.map((item) => (
              <button
                type="button"
                data-pod-association-card
                className="min-w-0 cursor-pointer rounded-lg border border-[var(--pod-admin-border)] bg-[var(--pod-admin-surface)] p-2.5 text-start text-[var(--pod-admin-text)] hover:border-[var(--pod-admin-brand)]"
                key={item.id}
                onClick={() => onSelect(item.id)}
                aria-label={item.name}
                title={item.name}
                disabled={loading}
              >
                {item.imageUrl ? (
                  <img
                    className="flex aspect-square w-full items-center justify-center rounded bg-white object-contain text-[#929aa2]"
                    src={item.imageUrl}
                    alt=""
                    loading="lazy"
                  />
                ) : (
                  <span className="flex aspect-square w-full items-center justify-center rounded bg-[var(--pod-admin-subtle)] text-[32px] text-[#929aa2]">
                    <PictureOutlined />
                  </span>
                )}
                <span className="mt-2.5 block min-h-10 line-clamp-2 font-medium">{item.name}</span>
                {item.description && (
                  <small className="text-[var(--pod-admin-muted)]">{item.description}</small>
                )}
              </button>
            ))}
          </div>
          <div className="mt-5 flex justify-center">
            <Pagination
              compact
              disabled={loading}
              current={page}
              pageSize={pageSize}
              total={total}
              onChange={onPageChange}
              showSizeChanger={false}
            />
          </div>
        </>
      ) : (
        <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={emptyMessage} />
      )}
    </Modal>
  );
}
