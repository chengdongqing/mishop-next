"use client";
import { useAdminT } from "@/i18n/admin/client";
import type { DesignOption } from "@/modules/customization/product-binding-model";
import { useState } from "react";
import AssociationPicker from "../association-picker";

export default function DesignPicker({
  open,
  onCancel,
  onSelect,
  searching,
  options,
  selected,
  search,
}: {
  open: boolean;
  onCancel: () => void;
  onSelect: (id: number) => void;
  searching: boolean;
  options: DesignOption[];
  selected: number[];
  search: (value: string) => void;
}) {
  const t = useAdminT();
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const pageSize = 12;
  const available = options.filter((option) => !selected.includes(option.id));
  const current = Math.min(page, Math.max(1, Math.ceil(available.length / pageSize)));
  return (
    <AssociationPicker
      open={open}
      title={t("binding.chooseDesignTitle")}
      placeholder={t("binding.searchDesign")}
      query={query}
      onQueryChange={(value) => {
        setQuery(value);
        setPage(1);
        search(value);
      }}
      onSearch={search}
      onCancel={onCancel}
      loading={searching}
      items={available.slice((current - 1) * pageSize, current * pageSize).map((d) => ({
        id: d.id,
        name: d.name,
        imageUrl: d.previewUrl,
        description: d.width && d.height ? d.width + " × " + d.height : "#" + d.id,
      }))}
      page={current}
      pageSize={pageSize}
      total={available.length}
      onPageChange={setPage}
      onSelect={onSelect}
    />
  );
}
