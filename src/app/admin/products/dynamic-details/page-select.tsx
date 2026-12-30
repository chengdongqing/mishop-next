"use client";
import { useEffect, useRef, useState } from "react";
import AdminSelect from "@/components/admin/admin-select";
import { useAdminT } from "@/i18n/admin/client";
import type { DynamicPageSummary } from "@/modules/admin/dynamic-page/contracts";
import { parseDynamicPageId } from "@/modules/products/presentation";
import { readDynamicCatalogPages, readDynamicPageSummary } from "../[id]/dynamic-page-actions";
const LIMIT = 10;
export default function PageSelect({
  value,
  onChange,
  pages,
  disabled,
  className,
}: {
  value: number;
  onChange: (id: number) => void;
  pages: DynamicPageSummary[];
  disabled?: boolean;
  className?: string;
}) {
  const t = useAdminT(),
    [search, setSearch] = useState(""),
    [open, setOpen] = useState(false),
    [items, setItems] = useState<DynamicPageSummary[]>([]),
    [selected, setSelected] = useState<DynamicPageSummary>(),
    [loadedFor, setLoadedFor] = useState<string>(),
    [loading, setLoading] = useState(false),
    [fallback, setFallback] = useState(false);
  const version = useRef(0);
  const known = pages.find((p) => p.id === value);
  useEffect(() => {
    if (!value || known || selected?.id === value) return;
    let active = true;
    void readDynamicPageSummary(value)
      .then((res) => {
        if (active && res.ok) setSelected(res.data);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [value, known, selected?.id]);
  useEffect(() => {
    if (!open) return;
    const v = ++version.current;
    const timer = setTimeout(async () => {
      try {
        // Identical action and SQL as the resource catalog: only page 1,
        // 10 candidates at a time, never append further scroll pages.
        const res = await readDynamicCatalogPages({ page: 1, pageSize: LIMIT, search }, true);
        if (v !== version.current) return;
        if (res.ok) {
          setFallback(false);
          setItems(res.data.items.slice(0, LIMIT));
        } else {
          setFallback(true);
          setItems([]);
        }
        setLoadedFor(search);
      } catch {
        if (v === version.current) {
          setFallback(true);
          setItems([]);
          setLoadedFor(search);
        }
      } finally {
        if (v === version.current) setLoading(false);
      }
    }, 150);
    return () => {
      clearTimeout(timer);
      version.current++;
    };
  }, [open, search]);
  const shown =
    loadedFor !== search
      ? []
      : fallback
        ? pages
            .filter((p) => p.name.toLowerCase().includes(search.trim().toLowerCase()))
            .slice(0, LIMIT)
        : items.slice(0, LIMIT);
  const candidates = (open ? shown : []).map((p) => ({ value: String(p.id), label: p.name }));
  const current =
    known ?? (selected?.id === value ? selected : undefined) ?? shown.find((p) => p.id === value);
  return (
    <AdminSelect
      className={className}
      label={t("catalog.dynamicTemplateShort")}
      required
      disabled={disabled}
      value={value ? String(value) : ""}
      placeholder={t("catalog.choose")}
      options={candidates}
      virtual={false}
      // A selected resource absent from the first ten is resolved separately for
      // display, not injected as an eleventh dropdown candidate.
      labelRender={({ label, value: id }) =>
        id === String(value) ? (current?.name ?? label ?? String(id)) : (label ?? String(id))
      }
      showSearch
      filterOption={false}
      loading={loading}
      onOpenChange={(next) => {
        version.current++;
        setOpen(next);
        if (next) {
          setLoadedFor(undefined);
          setLoading(true);
        } else {
          setSearch("");
          setLoadedFor(undefined);
          setLoading(false);
        }
      }}
      onSearch={(next) => {
        if (next === search) return;
        version.current++;
        setSearch(next);
        setLoadedFor(undefined);
        setLoading(true);
      }}
      onChange={(input) => {
        const id = parseDynamicPageId(input) ?? 0;
        setSelected(shown.find((p) => p.id === id));
        onChange(id);
      }}
    />
  );
}
