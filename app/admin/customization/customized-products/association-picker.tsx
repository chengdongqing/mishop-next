"use client";

import { Empty, Input, Modal, Pagination, Spin } from "antd";
import { PictureOutlined } from "@ant-design/icons";
import styles from "./[id]/campaign-detail.module.css";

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
      <Input.Search
        size="large"
        allowClear
        placeholder={placeholder}
        aria-label={placeholder}
        value={query}
        onChange={(e) => onQueryChange(e.target.value)}
        onSearch={onSearch}
        style={{ width: "min(100%,320px)" }}
      />
      <Spin spinning={loading}>
        {items.length ? (
          <>
            <div className={styles.artworkGrid}>
              {items.map((item) => (
                <button
                  type="button"
                  className={styles.artworkItem}
                  key={item.id}
                  onClick={() => onSelect(item.id)}
                  aria-label={item.name}
                  title={item.name}
                  disabled={loading}
                >
                  {item.imageUrl ? (
                    <img src={item.imageUrl} alt="" loading="lazy" />
                  ) : (
                    <span className={styles.artworkPlaceholder}>
                      <PictureOutlined />
                    </span>
                  )}
                  <span className={styles.artworkName}>{item.name}</span>
                  {item.description && <small>{item.description}</small>}
                </button>
              ))}
            </div>
            <div className={styles.pagination}>
              <Pagination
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
      </Spin>
    </Modal>
  );
}
