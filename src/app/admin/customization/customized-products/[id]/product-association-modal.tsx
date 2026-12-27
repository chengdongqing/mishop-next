"use client";
import { useDebounce } from "ahooks";
import { useEffect, useState } from "react";
import { useAdminT } from "@/i18n/admin/client";
import AssociationPicker, { type AssociationItem } from "../association-picker";
import { listAvailableCustomizationProducts } from "@/services/customization-bindings";

/** Same original thumbnail picker, mounted in the existing unsaved editor. */
export default function ProductAssociationModal({
  currentProductId,
  open,
  changing,
  onCancel,
  onSelect,
}: {
  currentProductId: number;
  open: boolean;
  changing: boolean;
  onCancel: () => void;
  onSelect: (id: number) => void;
}) {
  const t = useAdminT();
  const [query, setQuery] = useState("");
  const term = useDebounce(query, { wait: 250 });
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<{ items: AssociationItem[]; total: number; pageSize: number }>({
    items: [],
    total: 0,
    pageSize: 12,
  });
  const [error, setError] = useState(false);
  const [reload, setReload] = useState(0);
  useEffect(() => {
    if (!open) return;
    let ignore = false;
    setLoading(true);
    setError(false);
    void listAvailableCustomizationProducts(page, term)
      .then((result) => {
        if (ignore) return;
        if (!result.ok) {
          setError(true);
          return;
        }
        setData({
          items: result.products
            .filter((p) => p.id !== currentProductId && p.revision === 0)
            .map((p) => ({
              id: p.id,
              name: p.name,
              imageUrl: p.images[0],
              description: "#" + p.id,
            })),
          total: result.total,
          pageSize: result.pageSize,
        });
      })
      .catch(() => {
        if (!ignore) setError(true);
      })
      .finally(() => {
        if (!ignore) setLoading(false);
      });
    return () => {
      ignore = true;
    };
  }, [open, page, term, currentProductId, reload]);
  return (
    <>
      <AssociationPicker
        open={open}
        title={t("binding.changeProduct")}
        placeholder={t("binding.searchProduct")}
        query={query}
        onQueryChange={(value) => {
          setQuery(value);
          setPage(1);
        }}
        onSearch={(value) => {
          setQuery(value);
          setPage(1);
          setReload((r) => r + 1);
        }}
        onCancel={() => {
          if (!changing) onCancel();
        }}
        loading={loading || changing || term !== query}
        items={error ? [] : data.items}
        page={page}
        pageSize={data.pageSize}
        total={data.total}
        onPageChange={setPage}
        onSelect={onSelect}
        emptyMessage={error ? t("binding.productSelectionFailed") : t("binding.noAvailable")}
      />
    </>
  );
}
